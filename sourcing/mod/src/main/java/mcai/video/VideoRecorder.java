package mcai.video;

import com.google.gson.JsonObject;
import com.mojang.blaze3d.pipeline.RenderTarget;
import com.mojang.blaze3d.platform.GlStateManager;
import com.mojang.blaze3d.platform.Window;
import com.mojang.logging.LogUtils;
import mcai.ActionException;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Timer;
import org.lwjgl.glfw.GLFW;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL12;
import org.lwjgl.opengl.GL30;
import org.lwjgl.system.MemoryUtil;
import org.slf4j.Logger;

import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 逐帧录像（video 动作）。和 mc-anim 出片一样按帧算时间，不看墙上时间：
 * - 客户端：Minecraft.runTick 里 Timer.advanceTime 换成每帧正好走 20/帧率 刻（MinecraftMixin），
 *   服务端跟着这个钟放行（ServerGate），所以一帧画多久都行，片子里 1 秒始终是 20 刻、不快放不丢帧；
 * - 画面：每帧在 blitToScreen 之前从主帧缓冲读像素（世界、手、HUD、模组覆盖层都画完了），同步 glReadPixels 读进内存，
 *   管道喂给 ffmpeg 边录边压。不用 PBO 异步读：12-15 在 M5 上实测，三个 PBO 轮着读、glMapBuffer 取出来的帧大半整幅横向错位（像是按行绕了一截），
 *   同步读没有这个问题，1080p 一帧几毫秒，逐帧录不在乎；
 * - 声音：见 LoopbackAudio，每帧取 1/帧率 秒样本，录完和画面封进 mp4。
 * 画质两档（用户 2026-12-14 定「一般默认分享版画质，特别要求时导出 4K 60 帧」），参数照 mc-anim：
 * share = 分享版（pipeline/合成/成片.ts encodeShareVersion：1080p60 SVT-AV1 preset 6、2750 kbps，AAC 128k）；
 * 4k60 = 成片档（pipeline/渲/设置.ts：3840×2160 60 帧 x264 medium CRF 18、码率上限 40M，AAC 192k）。
 * 墙上时间跑的东西（模组在线程池里采样地图之类）在片子里会显得比实际快，因为录得比实时慢。
 */
public final class VideoRecorder {
    private static final Logger LOG = LogUtils.getLogger();
    private static final int POOL_SIZE = 4;
    private static final ByteBuffer END = ByteBuffer.allocate(0);
    private static final Pattern LUFS = Pattern.compile("I:\\s+(-?[\\d.]+|-inf) LUFS");
    private static final Pattern PEAK = Pattern.compile("Peak:\\s+(-?[\\d.]+|-inf) dBFS");

    public enum Quality {
        SHARE("share", 1920, 1080, "128k",
                List.of("-c:v", "libsvtav1", "-preset", "6", "-b:v", "2750k")),
        UHD("4k60", 3840, 2160, "192k",
                List.of("-c:v", "libx264", "-preset", "medium", "-crf", "18", "-maxrate", "40M", "-bufsize", "80M"));

        public final String id;
        public final int width, height;
        final String audioBitrate;
        final List<String> videoArgs;

        Quality(String id, int width, int height, String audioBitrate, List<String> videoArgs) {
            this.id = id;
            this.width = width;
            this.height = height;
            this.audioBitrate = audioBitrate;
            this.videoArgs = videoArgs;
        }

        public static Quality of(String id) {
            for (Quality q : values()) if (q.id.equals(id)) return q;
            throw new ActionException("quality 只认 share（默认，分享版 1080p60）和 4k60，收到的是 " + id);
        }
    }

    public record Settings(Path out, Quality quality, int fps, boolean audio, float volume, boolean music, String ffmpeg) {
    }

    private static volatile Session session;

    private VideoRecorder() {
    }

    public static boolean active() {
        return session != null;
    }

    /** 渲染线程：开录。返回开录时的设置；真正的第一帧是下一帧（这一帧的刻已经按墙钟算过了） */
    public static JsonObject start(Settings st) throws IOException {
        if (session != null) throw new ActionException("已经在录了（" + session.st.out + "），先 video op=stop");
        Minecraft mc = Minecraft.getInstance();
        if (mc.level == null || mc.getSingleplayerServer() == null) throw new ActionException("录像要在单人世界里（服务端要跟着画面的钟走），现在没有打开单人世界");
        Session s = new Session(st);
        try {
            s.open(mc);
        } catch (Throwable t) {
            s.abandon(mc);
            s.killEncoder();
            throw t;
        }
        session = s;
        JsonObject o = new JsonObject();
        o.addProperty("out", st.out.toString());
        o.addProperty("quality", st.quality.id);
        o.addProperty("size", s.w + "x" + s.h);
        o.addProperty("fps", st.fps);
        o.addProperty("audio", s.audio);
        if (st.audio && !s.audio) o.addProperty("audioError", "开不了 OpenAL 回环设备，这次没有声音（看游戏日志）");
        return o;
    }

    /** MinecraftMixin：代替 runTick 里的 timer.advanceTime(墙钟)。录着就按帧走，没录照旧 */
    public static int advanceTime(Timer timer, long millis) {
        int real = timer.advanceTime(millis); // 照常走一遍，墙钟的 lastMs 保持最新，停录时不会一下补很多刻
        Session s = session;
        if (s == null || !s.running) return real;
        Minecraft mc = Minecraft.getInstance();
        if (mc.level == null || mc.getSingleplayerServer() == null) {
            s.fail(new IllegalStateException("录到一半离开了单人世界"));
            return real;
        }
        if (s.error != null) {
            s.running = false;
            ServerGate.end();
            return real;
        }
        s.clock += 20;
        int ticks = (int) (s.clock / s.fps);
        s.clock -= (long) ticks * s.fps;
        timer.partialTick = s.clock / (float) s.fps;
        timer.tickDelta = 20f / s.fps;
        s.serverWaitNanos += ServerGate.runTicks(ticks);
        s.frameReady = true;
        return ticks;
    }

    /** blitToScreen 之前读像素、取声音。返回实际送入编码队列的帧号（从 0 起），未取帧时返回 -1。 */
    public static long captureFrame() {
        Session s = session;
        if (s == null || !s.running || !s.frameReady) return -1;
        s.frameReady = false;
        try {
            s.capture(Minecraft.getInstance());
            return s.written - 1;
        } catch (Throwable t) {
            s.fail(t);
            return -1;
        }
    }

    public static JsonObject status() {
        Session s = session;
        JsonObject o = new JsonObject();
        o.addProperty("recording", s != null);
        if (s == null) return o;
        s.describe(o);
        return o;
    }

    /** 渲染线程：停录、恢复窗口和声音；返回的会话交给调用方在别的线程上等 ffmpeg 收尾（finish） */
    public static Session stopOnClient() {
        Session s = session;
        if (s == null) throw new ActionException("没在录像");
        session = null;
        s.closeOnClient(Minecraft.getInstance());
        return s;
    }

    public static final class Session {
        final Settings st;
        final int w, h, fps, frameBytes;
        final Path work, videoFile, audioFile, logFile;
        volatile boolean running;
        volatile Throwable error;
        boolean frameReady;
        boolean audio;
        long clock;
        long written;
        long serverWaitNanos;
        int resized;
        long startNanos;
        private final List<ByteBuffer> buffers = new ArrayList<>();
        private final BlockingQueue<ByteBuffer> pool = new ArrayBlockingQueue<>(POOL_SIZE);
        private final BlockingQueue<ByteBuffer> queue = new ArrayBlockingQueue<>(POOL_SIZE + 1);
        private Process ffmpeg;
        private Thread writer;
        private FileChannel audioOut;
        private ByteBuffer audioBuf;
        private long audioClock;
        private long audioSamples;
        private boolean vsync;

        Session(Settings st) throws IOException {
            this.st = st;
            this.w = st.quality.width;
            this.h = st.quality.height;
            this.fps = st.fps;
            this.frameBytes = w * h * 4;
            String name = st.out.getFileName().toString().replaceFirst("\\.[^.]+$", "");
            // 失败的录制会留下中间文件。同名重录只能清理本次创建的目录，不能覆盖或删掉上一次的现场。
            Path parent = Files.createDirectories(st.out.toAbsolutePath().getParent());
            this.work = Files.createTempDirectory(parent, "." + name + ".录像中-");
            this.videoFile = work.resolve("画面.mkv");
            this.audioFile = work.resolve("声音.pcm");
            this.logFile = work.resolve("ffmpeg.log");
        }

        void open(Minecraft mc) throws IOException {
            // ffmpeg 先起：参数不对、找不到编码器时直接报错，不用先折腾窗口和声音
            List<String> cmd = new ArrayList<>(List.of(st.ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
                    "-f", "rawvideo", "-pix_fmt", "bgra", "-s", w + "x" + h, "-framerate", String.valueOf(fps), "-i", "pipe:0",
                    // OpenGL 读出来是从下往上的行；RGB 转 BT.709 有限范围，标签和 mc-anim 成片一致。
                    // 输入是裸 RGB，帧上没有色彩标签，只写 -color_trc 等编码参数时 AV1、x264 码流里的传递特性、原色都是 unknown（12-15 实测），要 setparams 给帧打上
                    "-vf", "vflip,scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,"
                            + "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv"));
            cmd.addAll(st.quality.videoArgs);
            cmd.addAll(List.of("-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
                    "-an", videoFile.toString()));
            ffmpeg = new ProcessBuilder(cmd).redirectErrorStream(true).redirectOutput(logFile.toFile()).start();
            for (int i = 0; i < POOL_SIZE; i++) {
                ByteBuffer b = MemoryUtil.memAlloc(frameBytes);
                buffers.add(b);
                pool.add(b);
            }
            writer = new Thread(this::writeLoop, "mcai-video-writer");
            writer.setDaemon(true);
            writer.start();

            Window win = mc.getWindow();
            vsync = mc.options.enableVsync().get();
            win.updateVsync(false);
            applySize(mc);

            if (st.audio) {
                audio = LoopbackAudio.begin(st.volume, st.music);
                if (audio) {
                    audioOut = FileChannel.open(audioFile, StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
                    audioBuf = MemoryUtil.memAlloc((LoopbackAudio.RATE / fps + 1) * LoopbackAudio.BYTES_PER_SAMPLE);
                }
            }
            // 从当前的分刻接着走，开录那一下画面不跳
            clock = Math.round(mc.getFrameTime() * fps) % fps;
            ServerGate.begin();
            startNanos = System.nanoTime();
            running = true;
        }

        private void applySize(Minecraft mc) {
            Window win = mc.getWindow();
            win.setWidth(w);
            win.setHeight(h);
            mc.resizeDisplay(); // 界面缩放、HUD 布局按录像尺寸重算（和窗口真有这么大时一样），主帧缓冲跟着变
        }

        void capture(Minecraft mc) throws Exception {
            RenderTarget main = mc.getMainRenderTarget();
            if (main.width != w || main.height != h) {
                // 窗口事件把尺寸改回去了（隐藏的窗口一般不会有）：改回来，这一帧照读（可能缺一块），记个数
                resized++;
                applySize(mc);
            }
            ByteBuffer dst = takeBuffer();
            GlStateManager._glBindFramebuffer(GL30.GL_READ_FRAMEBUFFER, main.frameBufferId);
            GL11.glPixelStorei(GL11.GL_PACK_ALIGNMENT, 4);
            GL11.glPixelStorei(GL11.GL_PACK_ROW_LENGTH, 0);
            GL11.glPixelStorei(GL11.GL_PACK_SKIP_PIXELS, 0);
            GL11.glPixelStorei(GL11.GL_PACK_SKIP_ROWS, 0);
            // BGRA + 8_8_8_8_REV 是 macOS 上不用转换的快路径，内存里的字节顺序就是 ffmpeg 的 bgra
            dst.clear();
            GL11.glReadPixels(0, 0, w, h, GL12.GL_BGRA, GL12.GL_UNSIGNED_INT_8_8_8_8_REV, dst);
            GlStateManager._glBindFramebuffer(GL30.GL_READ_FRAMEBUFFER, 0);
            dst.position(0).limit(frameBytes);
            queue.put(dst);
            written++;
            if (audioOut != null) writeAudio();
        }

        /** 这一帧的声音：48000/帧率 个样本（除不尽的累计着补），设备没了就写静音，保证声音和画面一样长 */
        private void writeAudio() throws IOException {
            audioClock += LoopbackAudio.RATE;
            int n = (int) (audioClock / fps);
            audioClock -= (long) n * fps;
            if (!LoopbackAudio.render(audioBuf, n)) {
                audioBuf.clear().limit(n * LoopbackAudio.BYTES_PER_SAMPLE);
                MemoryUtil.memSet(audioBuf, 0);
            }
            audioBuf.position(0).limit(n * LoopbackAudio.BYTES_PER_SAMPLE);
            while (audioBuf.hasRemaining()) audioOut.write(audioBuf);
            audioSamples += n;
        }

        /** 取一块空的帧缓冲。写线程跟不上时在这里等（逐帧录，游戏等编码器） */
        private ByteBuffer takeBuffer() throws InterruptedException {
            while (true) {
                if (error != null) throw new IllegalStateException("写 ffmpeg 出错", error);
                ByteBuffer b = pool.poll(200, TimeUnit.MILLISECONDS);
                if (b != null) return b;
            }
        }

        private void writeLoop() {
            byte[] chunk = new byte[1 << 20];
            try (OutputStream os = ffmpeg.getOutputStream()) {
                while (true) {
                    ByteBuffer b = queue.take();
                    if (b == END) break;
                    while (b.hasRemaining()) {
                        int n = Math.min(chunk.length, b.remaining());
                        b.get(chunk, 0, n);
                        os.write(chunk, 0, n);
                    }
                    pool.put(b);
                }
            } catch (Throwable t) {
                if (error == null) error = t;
            }
        }

        void fail(Throwable t) {
            LOG.error("[mcai] 录像出错，停止取帧（video op=stop 收尾，已录的部分照样出片）", t);
            if (error == null) error = t;
            running = false;
            ServerGate.end();
        }

        void describe(JsonObject o) {
            o.addProperty("out", st.out.toString());
            o.addProperty("quality", st.quality.id);
            o.addProperty("frames", written);
            o.addProperty("seconds", Math.round(written * 100.0 / fps) / 100.0);
            double wall = (System.nanoTime() - startNanos) / 1e9;
            o.addProperty("wallSeconds", Math.round(wall * 10) / 10.0);
            o.addProperty("speed", wall > 0 ? Math.round(written / (double) fps / wall * 100) / 100.0 : 0);
            o.addProperty("serverWaitSeconds", Math.round(serverWaitNanos / 1e8) / 10.0);
            if (resized > 0) o.addProperty("resizedFrames", resized);
            if (error != null) o.addProperty("error", error.toString());
        }

        /** 渲染线程：停钟、恢复窗口尺寸、垂直同步和声音设备 */
        void closeOnClient(Minecraft mc) {
            abandon(mc);
        }

        /** 渲染线程：恢复窗口和声音（开录失败时也走这里） */
        void abandon(Minecraft mc) {
            running = false;
            ServerGate.end();
            Window win = mc.getWindow();
            int[] fw = new int[1], fh = new int[1];
            GLFW.glfwGetFramebufferSize(win.getWindow(), fw, fh);
            if (fw[0] > 0 && fh[0] > 0 && (win.getWidth() != fw[0] || win.getHeight() != fh[0])) {
                win.setWidth(fw[0]);
                win.setHeight(fh[0]);
                mc.resizeDisplay();
            }
            win.updateVsync(vsync);
            if (audio) LoopbackAudio.end();
            if (audioOut != null) {
                try {
                    audioOut.close();
                } catch (IOException e) {
                    if (error == null) error = e;
                }
            }
        }

        /** 开录失败时：叫停写线程和 ffmpeg，放掉帧缓冲 */
        void killEncoder() {
            if (writer != null) queue.offer(END);
            if (ffmpeg != null) ffmpeg.destroy();
            if (writer != null) {
                try {
                    writer.join(5000);
                } catch (InterruptedException ignored) {
                    Thread.currentThread().interrupt();
                }
            }
            for (ByteBuffer b : buffers) MemoryUtil.memFree(b);
            buffers.clear();
            if (audioBuf != null) MemoryUtil.memFree(audioBuf);
            audioBuf = null;
        }

        /** 别的线程上：等写线程和 ffmpeg 压完，封进 mp4（有声音就压 AAC），量一下响度。出错时留着工作目录 */
        public JsonObject finish() throws Exception {
            JsonObject o = new JsonObject();
            describe(o);
            if (writer != null) {
                queue.put(END);
                writer.join();
            }
            int code = ffmpeg.waitFor();
            for (ByteBuffer b : buffers) MemoryUtil.memFree(b);
            buffers.clear();
            if (audioBuf != null) MemoryUtil.memFree(audioBuf);
            audioBuf = null;
            if (code != 0 || !Files.isRegularFile(videoFile)) {
                throw new ActionException("ffmpeg 压画面失败（退出码 " + code + "），日志：" + logFile + "\n" + tail(logFile));
            }
            if (written == 0) throw new ActionException("一帧都没录到（开录后游戏没再画过帧？）；工作目录 " + work);
            Files.createDirectories(st.out.toAbsolutePath().getParent());
            List<String> mux = new ArrayList<>(List.of(st.ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", videoFile.toString()));
            if (audio) mux.addAll(List.of("-f", "s16le", "-ar", String.valueOf(LoopbackAudio.RATE), "-ac", String.valueOf(LoopbackAudio.CHANNELS), "-i", audioFile.toString()));
            mux.addAll(List.of("-map", "0:v"));
            if (audio) mux.addAll(List.of("-map", "1:a", "-c:a", "aac", "-b:a", st.quality.audioBitrate));
            mux.addAll(List.of("-c:v", "copy", "-movflags", "+faststart", st.out.toString()));
            run(mux, "封装 mp4");
            o.addProperty("bytes", Files.size(st.out));
            if (audio) {
                o.addProperty("audioSeconds", Math.round(audioSamples * 100.0 / LoopbackAudio.RATE) / 100.0);
                measureLoudness(o);
            }
            deleteWork();
            return o;
        }

        private void measureLoudness(JsonObject o) {
            try {
                Process p = new ProcessBuilder(st.ffmpeg, "-hide_banner", "-nostats", "-f", "s16le", "-ar", String.valueOf(LoopbackAudio.RATE),
                        "-ac", String.valueOf(LoopbackAudio.CHANNELS), "-i", audioFile.toString(), "-af", "ebur128=peak=sample", "-f", "null", "-")
                        .redirectErrorStream(true).start();
                String text = new String(p.getInputStream().readAllBytes());
                p.waitFor();
                int summary = text.lastIndexOf("Summary:");
                String tail = summary < 0 ? text : text.substring(summary);
                Matcher m = LUFS.matcher(tail);
                if (m.find()) o.addProperty("loudnessLufs", m.group(1));
                m = PEAK.matcher(tail);
                if (m.find()) o.addProperty("peakDbfs", m.group(1));
            } catch (Exception e) {
                LOG.warn("[mcai] 录像：量响度失败", e);
            }
        }

        private void run(List<String> cmd, String what) throws Exception {
            Path log = work.resolve(what + ".log");
            Process p = new ProcessBuilder(cmd).redirectErrorStream(true).redirectOutput(log.toFile()).start();
            int code = p.waitFor();
            if (code != 0) throw new ActionException(what + "失败（退出码 " + code + "）：" + tail(log));
        }

        private void deleteWork() {
            try (var files = Files.list(work)) {
                for (Path f : files.toList()) Files.deleteIfExists(f);
                Files.deleteIfExists(work);
            } catch (IOException e) {
                LOG.warn("[mcai] 录像：删不掉工作目录 {}", work, e);
            }
        }

        private static String tail(Path log) {
            try {
                List<String> lines = Files.readAllLines(log);
                return String.join("\n", lines.subList(Math.max(0, lines.size() - 15), lines.size()));
            } catch (IOException e) {
                return "（读不到日志）";
            }
        }
    }

    /** 找 ffmpeg：参数 > 环境变量 MCAI_FFMPEG > PATH > Homebrew、/usr/local、/usr/bin。游戏是启动器起的，PATH 不一定带 Homebrew */
    public static String findFfmpeg(String given) {
        if (given != null && !given.isBlank()) return given;
        String env = System.getenv("MCAI_FFMPEG");
        if (env != null && !env.isBlank()) return env;
        String exe = System.getProperty("os.name").toLowerCase().contains("win") ? "ffmpeg.exe" : "ffmpeg";
        for (String dir : System.getenv().getOrDefault("PATH", "").split(File.pathSeparator)) {
            if (dir.isBlank()) continue;
            Path p = Path.of(dir, exe);
            if (Files.isExecutable(p)) return p.toString();
        }
        for (String p : new String[]{"/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg"}) {
            if (Files.isExecutable(Path.of(p))) return p;
        }
        throw new ActionException("找不到 ffmpeg：用 ffmpeg=<路径> 指定，或设环境变量 MCAI_FFMPEG");
    }
}
