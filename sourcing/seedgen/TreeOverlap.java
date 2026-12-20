package mcanim.seedgen.mixin;

import java.util.ArrayList;
import mobius.voxyseedgen.terrain.TreeCover;
import mobius.voxyseedgen.terrain.TreeShape;
import mobius.voxyseedgen.terrain.TreeTemplate;
import mobius.voxyseedgen.terrain.TreeTemplate.Column;
import mobius.voxyseedgen.terrain.TreeTemplate.Span;
import net.minecraft.world.level.block.LeavesBlock;
import net.minecraft.world.level.block.state.BlockState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

// 0.3.1 在同一列只保留最高的模板，斜坡上的樱花树会被邻树截掉树干。
// 只在两棵树重叠处合并它们原有的方块，不挪树、不补模板，冰山等非树地物仍由原逻辑处理。
@Mixin(value = TreeCover.class, remap = false)
public abstract class TreeOverlap {
    @Inject(method = "offer", at = @At("HEAD"), cancellable = true, require = 1)
    private static void combine(TreeCover.Canopy canopy, TreeShape shape, TreeTemplate tree, int rotation,
                                int base, int trunkTop, int x, int z, int cx, int cz, CallbackInfo event) {
        if (!canopy.present || canopy.template == null || tree == null) return;
        Column next = tree.columnAt(rotation, x - cx, z - cz);
        if (next == null || !isLeaf(shape.leaves()) || !isLeaf(canopy.species.leaves())) return;
        Column old = canopy.template;
        int oldBase = canopy.templateBase;
        int bottom = Math.min(oldBase + old.spans()[0].bottom(), base + next.spans()[0].bottom());
        int top = Math.max(oldBase + old.top(), base + next.top());
        BlockState[] blocks = new BlockState[top - bottom];
        boolean higher = base + next.top() > oldBase + old.top();
        place(blocks, old, oldBase - bottom, false);
        place(blocks, next, base - bottom, higher);
        var spans = new ArrayList<Span>();
        for (int i = 0; i < blocks.length;) {
            int j = i + 1;
            while (j < blocks.length && blocks[j] == blocks[i]) j++;
            if (blocks[i] != null) spans.add(new Span(i, j, blocks[i]));
            i = j;
        }
        if (higher) canopy.species = shape;
        canopy.template = new Column(spans.toArray(new Span[0]), blocks.length);
        canopy.templateBase = bottom;
        event.cancel();
    }

    @Unique
    private static boolean isLeaf(BlockState state) {
        return state != null && state.m_60734_() instanceof LeavesBlock; // getBlock
    }

    @Unique
    private static void place(BlockState[] blocks, Column column, int offset, boolean higher) {
        for (Span span : column.spans()) {
            for (int i = offset + span.bottom(); i < offset + span.top(); i++) {
                // 同一格木头优先于叶片，其他冲突保留 SeedGen 的树冠高度优先级。
                BlockState old = blocks[i];
                if (old == null || (isLeaf(old) == isLeaf(span.state()) ? higher : isLeaf(old))) blocks[i] = span.state();
            }
        }
    }
}
