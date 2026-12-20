package mcai.mixin;

import com.mojang.blaze3d.audio.Library;
import mcai.video.LoopbackAudio;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

import java.nio.IntBuffer;

/** 录像录声音时把声音引擎换到 OpenAL Soft 的回环设备（见 mcai.video.LoopbackAudio）；没在录时三处都照原样走 */
@Mixin(Library.class)
public class LibraryMixin {
    @Inject(method = "openDeviceOrFallback", at = @At("HEAD"), cancellable = true)
    private static void mcai$openLoopback(String name, CallbackInfoReturnable<Long> cir) {
        if (!LoopbackAudio.wanted) return;
        long dev = LoopbackAudio.openLoopback();
        if (dev != 0) cir.setReturnValue(dev);
    }

    /** 原版建上下文不带属性；回环设备要在属性里写明采样率和格式 */
    @Redirect(method = "init", at = @At(value = "INVOKE", target = "Lorg/lwjgl/openal/ALC10;alcCreateContext(JLjava/nio/IntBuffer;)J", remap = false))
    private long mcai$createContext(long device, IntBuffer attrs) {
        return LoopbackAudio.createContext(device, attrs);
    }

    @Inject(method = "cleanup", at = @At("HEAD"))
    private void mcai$cleanup(CallbackInfo ci) {
        LoopbackAudio.onCleanup();
    }
}
