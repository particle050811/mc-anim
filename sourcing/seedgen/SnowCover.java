package mcanim.seedgen.mixin;

import net.minecraft.world.level.block.state.BlockState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

// 0.3.1 把会积雪的地表整格换成雪块（给远景看的近似），露出来的草坡、石坡都没了。
// 逐格取样要真的地表，雪层由 Tile 按游戏的规矩盖在最上面。
@Mixin(targets = "mobius.voxyseedgen.terrain.OverworldColumns", remap = false)
public abstract class SnowCover {
    @Redirect(method = "*", at = @At(value = "INVOKE", target = "Lmobius/voxyseedgen/terrain/OverworldColumns;acceptsSnow(Lnet/minecraft/world/level/block/state/BlockState;)Z"), require = 1)
    private boolean keepSurface(BlockState state) { return false; }
}
