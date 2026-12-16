package mcanim.seedgen.mixin;

import java.util.Set;
import mobius.voxyseedgen.terrain.TreeCover;
import mobius.voxyseedgen.terrain.TreeShape;
import mobius.voxyseedgen.terrain.TreeSpecies;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

// 海滩和河岸：根在水下时 0.3.1 会略过树干，却仍在陆地侧画树叶。
// 用树根的水位判整棵陆生树是否能放；保留沼泽、红树及非树地物的水下规则。
@Mixin(targets = "mobius.voxyseedgen.terrain.TreeCover$Placement", remap = false)
public abstract class TreeGround {
    @Unique private static final Set<TreeSpecies> LAND_TREES = Set.of(
        TreeSpecies.OAK, TreeSpecies.BIRCH, TreeSpecies.SPRUCE, TreeSpecies.MEGA_SPRUCE,
        TreeSpecies.JUNGLE, TreeSpecies.MEGA_JUNGLE, TreeSpecies.ACACIA, TreeSpecies.DARK_OAK, TreeSpecies.CHERRY);
    @Shadow int base;
    @Shadow TreeShape species;
    @Shadow boolean steep;

    @Inject(method = "anchor", at = @At("RETURN"), require = 1)
    private void checkRoot(long seed, TreeCover.Ground ground, CallbackInfo event) {
        if (base < ground.waterTop() && species != null && LAND_TREES.contains(species)) steep = true;
    }
}
