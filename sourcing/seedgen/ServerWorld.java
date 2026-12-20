package mcanim.seedgen.mixin;

import mobius.voxyseedgen.terrain.WorldBasis;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.Level;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Overwrite;
import org.spongepowered.asm.mixin.Shadow;

@Mixin(value = WorldBasis.class, remap = false)
public abstract class ServerWorld {
    @Shadow public abstract ServerLevel level();

    /**
     * @author mc-anim
     * @reason 0.3.1 的回退分支引用 ClientLevel，专用服即使有世界也在类校验时失败。
     * 取材固定从 ServerLevel 建 WorldBasis，根本不需要客户端。仅在沙盒的服务端加载。
     */
    @Overwrite
    public Level anyLevel() {
        return level();
    }
}
