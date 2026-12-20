package mcai.video;

import com.mojang.logging.LogUtils;
import net.minecraft.client.Minecraft;
import net.minecraft.sounds.SoundSource;
import org.lwjgl.openal.ALC10;
import org.lwjgl.openal.SOFTLoopback;
import org.lwjgl.system.MemoryStack;
import org.slf4j.Logger;

import java.nio.ByteBuffer;
import java.nio.IntBuffer;

/**
 * 录像的声音：录的时候把游戏的声音引擎换到 OpenAL Soft 的回环设备（ALC_SOFT_loopback），每录一帧取正好 1/帧率 秒的样本。
 * 声音和画面同一个钟，逐帧录多慢都对得上；声音不出扬声器（测试实例主音量是 0，录的时候按 volume 临时开到 1，见 OptionsMixin），录完换回原来的设备。
 * 设备、上下文由 LibraryMixin 在 Library.init 里换；这里的状态只在渲染线程上读写（声音引擎的 reload 和每帧取样都在渲染线程）。
 */
public final class LoopbackAudio {
    private static final Logger LOG = LogUtils.getLogger();
    /** 48 kHz：60 帧时一帧正好 800 个样本，和 mc-anim 成片的声音同一个采样率 */
    public static final int RATE = 48000;
    public static final int CHANNELS = 2;
    public static final int BYTES_PER_SAMPLE = 2 * CHANNELS;

    /** 声音引擎下次开设备时要不要开回环设备（LibraryMixin 读） */
    public static volatile boolean wanted;
    /** 当前的回环设备，0 = 没开（Library.cleanup 关设备前清零，免得对已关的设备取样） */
    private static long device;
    private static float masterVolume = 1f;
    private static boolean music;

    private LoopbackAudio() {
    }

    /** 渲染线程：换到回环设备。返回 true 表示换好了 */
    static boolean begin(float volume, boolean withMusic) {
        masterVolume = volume;
        music = withMusic;
        wanted = true;
        device = 0;
        // reload = 关掉现有设备再按 Library.init 开，正在放的声音会停（开录前停掉无妨）
        Minecraft.getInstance().getSoundManager().reload();
        if (device == 0) {
            wanted = false;
            Minecraft.getInstance().getSoundManager().reload();
            return false;
        }
        return true;
    }

    /** 渲染线程：换回原来的设备（主音量回到设置里的值） */
    static void end() {
        if (!wanted) return;
        wanted = false;
        Minecraft.getInstance().getSoundManager().reload();
        device = 0;
    }

    /** 渲染线程：取 samples 个样本（每个样本左右两声道 16 位）写进 out，out 至少 samples × 4 字节 */
    static boolean render(ByteBuffer out, int samples) {
        if (device == 0) return false;
        out.clear().limit(samples * BYTES_PER_SAMPLE);
        SOFTLoopback.alcRenderSamplesSOFT(device, out, samples);
        return true;
    }

    // ---- 下面给 LibraryMixin 用 ----

    /** Library.openDeviceOrFallback 开头：要回环就开一个回环设备返回，开不了返回 0（照常开真设备） */
    public static long openLoopback() {
        long dev = SOFTLoopback.alcLoopbackOpenDeviceSOFT((ByteBuffer) null);
        if (dev == 0) {
            LOG.error("[mcai] 录像：开不了 OpenAL 回环设备，这次录像没有声音");
            return 0;
        }
        if (!SOFTLoopback.alcIsRenderFormatSupportedSOFT(dev, RATE, SOFTLoopback.ALC_STEREO_SOFT, SOFTLoopback.ALC_SHORT_SOFT)) {
            LOG.error("[mcai] 录像：回环设备不支持 48kHz 立体声 16 位，这次录像没有声音");
            ALC10.alcCloseDevice(dev);
            return 0;
        }
        device = dev;
        return dev;
    }

    /** Library.init 建上下文：回环设备必须在属性里写明输出格式，否则建不起来 */
    public static long createContext(long dev, IntBuffer attrs) {
        if (dev == 0 || dev != device) return ALC10.alcCreateContext(dev, attrs);
        try (MemoryStack stack = MemoryStack.stackPush()) {
            IntBuffer loop = stack.ints(
                    ALC10.ALC_FREQUENCY, RATE,
                    SOFTLoopback.ALC_FORMAT_CHANNELS_SOFT, SOFTLoopback.ALC_STEREO_SOFT,
                    SOFTLoopback.ALC_FORMAT_TYPE_SOFT, SOFTLoopback.ALC_SHORT_SOFT,
                    0);
            return ALC10.alcCreateContext(dev, loop);
        }
    }

    /** Library.cleanup 开头：要关的是回环设备就先清零 */
    public static void onCleanup() {
        device = 0;
    }

    /** Options.getSoundSourceVolume：录着声音时主音量按 volume，音乐默认关（随机的背景音乐会盖住要听的音效） */
    public static Float volumeOverride(SoundSource source) {
        if (!wanted) return null;
        if (source == SoundSource.MASTER) return masterVolume;
        if (source == SoundSource.MUSIC && !music) return 0f;
        return null;
    }
}
