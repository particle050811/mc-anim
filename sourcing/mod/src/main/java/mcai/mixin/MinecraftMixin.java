package mcai.mixin;

import mcai.Throttle;
import mcai.action.TraceAction;
import mcai.video.VideoRecorder;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Timer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Minecraft.class)
public class MinecraftMixin {
    /** 空闲限帧：runTick 末尾按这个数 limitDisplayFPS（小于 260 才限），所以改返回值就够，不碰设置 */
    @Inject(method = "getFramerateLimit", at = @At("RETURN"), cancellable = true)
    private void mcai$idleFps(CallbackInfoReturnable<Integer> cir) {
        cir.setReturnValue(Throttle.limit((Minecraft) (Object) this, cir.getReturnValueI()));
    }

    /** 录像的帧钟：录着时每帧正好走 20/帧率 刻，并等服务端跑完这些刻（mcai.video.VideoRecorder.advanceTime）；没录照旧按墙钟 */
    @Redirect(method = "runTick", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/Timer;advanceTime(J)I"))
    private int mcai$frameClock(Timer timer, long millis) {
        return VideoRecorder.advanceTime(timer, millis);
    }

    /** 录像取帧：blitToScreen 之前主帧缓冲里是这一帧的全部（世界、手、HUD、模组覆盖层） */
    @Inject(method = "runTick", at = @At(value = "INVOKE", target = "Lcom/mojang/blaze3d/pipeline/RenderTarget;blitToScreen(II)V"))
    private void mcai$captureFrame(boolean renderLevel, CallbackInfo ci) {
        long frame = VideoRecorder.captureFrame();
        TraceAction.render((Minecraft) (Object) this, frame);
    }
}
