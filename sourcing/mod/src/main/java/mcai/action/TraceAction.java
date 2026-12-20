package mcai.action;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import mcai.Action;
import mcai.ActionException;
import mcai.Args;
import mcai.Freeze;
import mcai.Game;
import mcai.PlayerInput;
import net.minecraft.client.Minecraft;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraftforge.client.event.ClientPlayerNetworkEvent;
import net.minecraftforge.event.TickEvent;
import net.minecraftforge.event.entity.EntityJoinLevelEvent;
import net.minecraftforge.event.entity.EntityLeaveLevelEvent;
import net.minecraftforge.eventbus.api.EventPriority;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.ModList;
import net.minecraftforge.registries.ForgeRegistries;

import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.StandardOpenOption;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 短时实机诊断。只记录同一进程的单调时钟，不调游戏步长，不在绘制时读像素或写盘。 */
public final class TraceAction implements Action {
    private static volatile Capture current;

    public String name() { return "trace"; }
    public String doc() { return "按实际帧间隔记录相机、按键、拉弓刻数及指定实体的出现和移除。不能据此断言像素可见"; }
    public Where where() { return Where.HTTP; }
    public List<Param> params() {
        return List.of(Param.must("op", "start|mark|status|stop", "开始、标记、查看或保存并结束"),
                Param.opt("entity", "模组名:实体名,…", "start 时用逗号列出要跟踪的实体，默认只记帧和服务端刻"),
                Param.opt("stalls", "0|1", "start 时开启长帧抽样，超过 100 毫秒时采渲染线程栈，默认关"),
                Param.opt("label", "文字", "mark 的事件名"),
                Param.opt("out", "JSON 路径", "stop 时写入新文件，已有文件不覆盖"));
    }

    public static boolean active() {
        Capture c = current;
        return c != null && c.ended == null;
    }

    public JsonElement run(Args args) throws Exception {
        String op = args.str("op");
        if (op.equals("stop")) {
            requireCapture();
            var out = args.path("out");
            Files.createDirectories(out.toAbsolutePath().getParent());
            // 先打开文件。若目录不可写或文件名重复，原记录仍可换路径保存。
            Capture c;
            try (var writer = Files.newBufferedWriter(out, StandardOpenOption.CREATE_NEW)) {
                c = Game.onClient(() -> {
                    Capture pending = requireCapture();
                    pending.end("stop");
                    return pending;
                });
                new Gson().toJson(c, writer);
            }
            current = null;
            JsonObject result = c.summary();
            result.addProperty("out", out.toString());
            return result;
        }
        if (op.equals("start")) {
            if (current != null) throw new ActionException("已有记录，请先 trace op=stop out=…");
            Map<EntityType<?>, String> types = new LinkedHashMap<>();
            Map<String, String> jars = new LinkedHashMap<>();
            // 同名同版本的包也可能有不同逻辑。只在启动采集前的 HTTP 线程核对相关模组文件。
            jars.put("mcai", fileHash("mcai"));
            if (args.has("entity")) {
                for (String raw : args.str("entity").split(",", -1)) {
                    ResourceLocation id = ResourceLocation.tryParse(raw.trim());
                    if (id == null || !ForgeRegistries.ENTITY_TYPES.containsKey(id))
                        throw new ActionException("未知实体类型：" + raw);
                    types.put(ForgeRegistries.ENTITY_TYPES.getValue(id), id.toString());
                    if (!id.getNamespace().equals("minecraft")) jars.computeIfAbsent(id.getNamespace(), TraceAction::fileHash);
                }
            }
            String stalls = args.str("stalls", "0");
            if (!stalls.equals("1") && !stalls.equals("0")) throw new ActionException("stalls 只接受 0 或 1");
            return Game.onClient(() -> {
                var mc = Minecraft.getInstance();
                if (mc.level == null || mc.player == null || mc.getSingleplayerServer() == null)
                    throw new ActionException("请在单人世界内开始记录");
                current = new Capture(mc, types, jars, stalls.equals("1"));
                if (current.sampleStalls) current.watch(Thread.currentThread());
                return current.summary();
            });
        }
        return Game.onClient(() -> {
            if (op.equals("mark")) {
                Capture c = requireCapture();
                if (c.ended != null) throw new ActionException("记录已结束，请先保存");
                c.marks.add(new Mark(c.us(), args.str("label")));
            } else if (!op.equals("status")) {
                throw new ActionException("op 应为 start、mark、status 或 stop");
            }
            if (current != null) return current.summary();
            JsonObject idle = new JsonObject();
            idle.addProperty("active", false);
            return idle;
        });
    }

    private static String fileHash(String mod) {
        var info = ModList.get().getModFileById(mod);
        if (info == null) return "unknown";
        var path = info.getFile().getFilePath();
        if (!Files.isRegularFile(path)) return "unknown";
        try (var stream = new DigestInputStream(Files.newInputStream(path), MessageDigest.getInstance("SHA-256"))) {
            stream.transferTo(OutputStream.nullOutputStream());
            return HexFormat.of().formatHex(stream.getMessageDigest().digest());
        } catch (Exception e) {
            return "unknown";
        }
    }

    private static Capture requireCapture() {
        Capture c = current;
        if (c == null) throw new ActionException("还没有开始记录");
        return c;
    }

    private record Mark(long us, String label) {}
    private record Frame(long us, long tick, long clientTick, float partial, boolean frozen, long videoFrame,
                         boolean attack, boolean use, int useTicks, double x, double y, double z, float yaw, float pitch) {}
    private record Edge(long us, long tick, boolean client, boolean joined, int id, String type, String uuid,
                        double x, double y, double z) {}
    private record Pose(int frame, int id, double x, double y, double z) {}
    private record ServerTick(long us, long durationUs) {}
    private record Stall(long us, long sinceFrameUs, List<String> stack) {}

    private static final class Capture {
        final JsonObject start;
        final Map<String, String> jarSha256;
        final List<String> entities;
        final boolean sampleStalls;
        final List<Frame> frames = new ArrayList<>();
        final List<Mark> marks = new ArrayList<>();
        final List<Edge> edges = new ArrayList<>();
        final List<Pose> poses = new ArrayList<>();
        final List<ServerTick> serverTicks = new ArrayList<>();
        final List<Stall> stalls = new ArrayList<>();
        final transient Map<Integer, Entity> tracked = new LinkedHashMap<>();
        final transient Map<EntityType<?>, String> types;
        final transient ResourceLocation dimension;
        final transient long startNs;
        transient volatile long lastFrameUs;
        transient long tickStartUs = -1;
        volatile String ended;

        Capture(Minecraft mc, Map<EntityType<?>, String> types, Map<String, String> jars, boolean sampleStalls) {
            start = StateAction.describe(mc);
            this.types = types;
            entities = List.copyOf(types.values());
            dimension = mc.level.dimension().location();
            this.jarSha256 = jars;
            this.sampleStalls = sampleStalls;
            startNs = System.nanoTime();
        }

        void watch(Thread render) {
            // 只取调用位置，不取参数和局部变量。抽栈会扰动时序，量帧间隔时应关掉。
            Thread watcher = new Thread(() -> {
                while (ended == null && stalls.size() < 48) {
                    try { Thread.sleep(50); } catch (InterruptedException e) { return; }
                    long now = us(), lag = now - lastFrameUs;
                    if (ended != null || lag < 100_000) continue;
                    var stack = Arrays.stream(render.getStackTrace()).limit(40).map(StackTraceElement::toString).toList();
                    synchronized (this) {
                        if (ended == null) stalls.add(new Stall(now, lag, stack));
                    }
                }
            }, "mcai-长帧抽样");
            watcher.setDaemon(true);
            watcher.start();
        }

        long us() { return (System.nanoTime() - startNs) / 1000; }

        synchronized void end(String reason) {
            if (ended == null) ended = reason;
            tracked.clear();
        }

        // 集成服和客户端事件分属两条线程。客户端只追踪开始以后新出现的实体，避免每帧扫描整个世界。
        synchronized void edge(Entity e, String type, boolean joined) {
            if (ended != null || !e.level().dimension().location().equals(dimension)) return;
            boolean client = e.level().isClientSide;
            edges.add(new Edge(us(), e.level().getGameTime(), client, joined, e.getId(), type, e.getStringUUID(), e.getX(), e.getY(), e.getZ()));
            if (client) {
                if (joined) tracked.put(e.getId(), e);
                else tracked.remove(e.getId(), e);
            }
            if (edges.size() >= 16384) end("edgeLimit");
        }

        synchronized void serverTick(TickEvent.Phase phase) {
            if (ended != null) return;
            if (phase == TickEvent.Phase.START) tickStartUs = us();
            else if (tickStartUs >= 0) {
                long now = us();
                serverTicks.add(new ServerTick(now, now - tickStartUs));
                if (serverTicks.size() >= 8192) end("tickLimit");
            }
        }

        synchronized void frame(Minecraft mc, long videoFrame) {
            if (ended != null) return;
            if (mc.level == null || mc.player == null || !mc.level.dimension().location().equals(dimension)) {
                end("worldChanged");
                return;
            }
            var camera = mc.gameRenderer.getMainCamera();
            var at = camera.getPosition();
            int index = frames.size();
            float partial = mc.getFrameTime();
            lastFrameUs = us();
            frames.add(new Frame(lastFrameUs, mc.level.getGameTime(), PlayerInput.ticks(), partial,
                    Freeze.frozen, videoFrame, mc.options.keyAttack.isDown(), mc.options.keyUse.isDown(),
                    mc.player.getTicksUsingItem(), at.x, at.y, at.z, camera.getYRot(), camera.getXRot()));
            for (Entity e : tracked.values()) {
                // 插值位置是客户端候选，不能当作真正提交的网格或屏幕上的箭尖。
                var pos = e.getPosition(partial);
                poses.add(new Pose(index, e.getId(), pos.x, pos.y, pos.z));
                if (poses.size() >= 65536) { end("poseLimit"); return; }
            }
            if (frames.size() >= 8192) end("frameLimit");
        }

        synchronized JsonObject summary() {
            JsonObject o = new JsonObject();
            ReadyAction.identify(o);
            o.addProperty("active", ended == null);
            if (ended != null) o.addProperty("ended", ended);
            o.addProperty("frames", frames.size());
            o.addProperty("edges", edges.size());
            o.addProperty("poses", poses.size());
            o.addProperty("serverTicks", serverTicks.size());
            o.addProperty("stalls", stalls.size());
            if (ended != null && frames.size() > 1) {
                long[] gaps = new long[frames.size() - 1];
                for (int i = 0; i < gaps.length; i++) gaps[i] = frames.get(i+1).us - frames.get(i).us;
                Arrays.sort(gaps);
                o.addProperty("p95Ms", gaps[(int)Math.ceil(gaps.length * .95) - 1] / 1000.0);
                o.addProperty("maxMs", gaps[gaps.length - 1] / 1000.0);
            }
            return o;
        }
    }

    public static void render(Minecraft mc, long videoFrame) {
        Capture c = current;
        if (c != null && c.ended == null) c.frame(mc, videoFrame);
    }

    @SubscribeEvent
    public static void serverTick(TickEvent.ServerTickEvent event) {
        Capture c = current;
        if (c != null && c.ended == null) c.serverTick(event.phase);
    }

    private static void entity(Entity e, boolean joined) {
        Capture c = current;
        if (c == null || c.ended != null) return;
        String type = c.types.get(e.getType());
        if (type != null) c.edge(e, type, joined);
    }

    @SubscribeEvent(priority = EventPriority.LOWEST)
    public static void join(EntityJoinLevelEvent event) { entity(event.getEntity(), true); }
    @SubscribeEvent
    public static void leave(EntityLeaveLevelEvent event) { entity(event.getEntity(), false); }
    @SubscribeEvent
    public static void logout(ClientPlayerNetworkEvent.LoggingOut event) {
        Capture c = current;
        if (c != null) c.end("logout");
    }
}
