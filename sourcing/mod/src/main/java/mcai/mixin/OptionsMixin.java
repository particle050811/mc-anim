package mcai.mixin;

import mcai.video.LoopbackAudio;
import net.minecraft.client.Options;
import net.minecraft.sounds.SoundSource;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * 录像录声音时临时改读到的音量（主音量按 volume、背景音乐默认关），不改设置本身：存设置走的是 OptionInstance，不经过这里。
 * 测试实例的主音量是 0（不吵用户），声音引擎读到 0 时监听器增益就是 0，回环设备里也是静音，所以要在这里顶掉。
 */
@Mixin(Options.class)
public class OptionsMixin {
    @Inject(method = "getSoundSourceVolume", at = @At("HEAD"), cancellable = true)
    private void mcai$recordingVolume(SoundSource source, CallbackInfoReturnable<Float> cir) {
        Float v = LoopbackAudio.volumeOverride(source);
        if (v != null) cir.setReturnValue(v);
    }
}
