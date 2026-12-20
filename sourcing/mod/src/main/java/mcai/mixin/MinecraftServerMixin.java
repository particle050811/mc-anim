package mcai.mixin;

import mcai.video.ServerGate;
import net.minecraft.Util;
import net.minecraft.server.MinecraftServer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * 录像时服务端跟着画面的钟走（见 mcai.video.ServerGate）。runServer 的循环是「tickServer → waitUntilNextTick（managedBlock 到 !haveTime()）」，
 * 所以只改 haveTime：闸开着时有放行的刻就返回 false 去跑下一刻，否则返回 true 接着等；等的时候 pollTask 照常处理包和区块加载（它也看 haveTime）。
 */
@Mixin(MinecraftServer.class)
public abstract class MinecraftServerMixin {
    @Shadow
    protected long nextTickTime;
    @Shadow
    private long delayedTasksMaxNextTickTime;

    @Inject(method = "runServer", at = @At(value = "INVOKE", target = "Lnet/minecraft/server/MinecraftServer;tickServer(Ljava/util/function/BooleanSupplier;)V"))
    private void mcai$tickStarted(CallbackInfo ci) {
        ServerGate.started.incrementAndGet();
    }

    @Inject(method = "runServer", at = @At(value = "INVOKE", target = "Lnet/minecraft/server/MinecraftServer;tickServer(Ljava/util/function/BooleanSupplier;)V", shift = At.Shift.AFTER))
    private void mcai$tickDone(CallbackInfo ci) {
        ServerGate.done.incrementAndGet();
    }

    @Inject(method = "haveTime", at = @At("HEAD"), cancellable = true)
    private void mcai$frameGate(CallbackInfoReturnable<Boolean> cir) {
        if (!ServerGate.gated) return;
        // 墙钟不再决定什么时候跑下一刻：把「下一刻的时间」一直拨到现在，录得比实时慢也不报 Can't keep up，停录时也不会补跑一串刻
        long now = Util.getMillis();
        nextTickTime = now;
        delayedTasksMaxNextTickTime = now;
        cir.setReturnValue(ServerGate.shouldWait());
    }
}
