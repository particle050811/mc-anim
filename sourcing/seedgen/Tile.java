package mcanim.seedgen;

import java.io.IOException;
import java.nio.file.Path;
import java.util.Arrays;

import mobius.voxyseedgen.terrain.ColumnSpans;
import mobius.voxyseedgen.terrain.SeedTerrain;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.Holder;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.nbt.NbtIo;
import net.minecraft.tags.BlockTags;
import net.minecraft.world.level.EmptyBlockGetter;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.phys.shapes.CollisionContext;

// 每个任务独占一块 64 × 64 列。SeedGen 取的列和真实区块读出的列（sourcing/flesh）写成同一种 NBT，管线不分来源。
// 用服务端自带的 SRG 类编译，方法旁标 Mojmap 名。不把取样结果伪装成可玩的 .mca。
public final class Tile implements SeedTerrain.ColumnSink {
    public static final int SIDE = 64;
    private final int x0, z0, minY, maxY;
    private final int[][] columns = new int[SIDE * SIDE][];
    private final Palettes palettes = new Palettes();
    private int total;

    public Tile(int x0, int z0, int minY, int maxY) {
        this.x0 = x0;
        this.z0 = z0;
        this.minY = minY;
        this.maxY = maxY;
    }

    @Override public boolean wantsChunk(int cx, int cz) { return true; }
    @Override public void chunkFinished(int cx, int cz) {}

    public int state(BlockState state) { return palettes.state(state); }
    public int biome(Holder<Biome> biome) { return palettes.biome(biome); }

    /** 一列从最高格往下的段：每段 [段底的游戏 y, 状态号, 群系号]，首尾相接到维度底 */
    public void put(int x, int z, int[] runs) {
        int index = (z - z0) * SIDE + (x - x0);
        if (x < x0 || x >= x0 + SIDE || z < z0 || z >= z0 + SIDE || columns[index] != null)
            throw new IllegalStateException("重复列或越界 " + x + "," + z);
        if (runs[runs.length - 3] != minY) throw new IllegalStateException("缺列底 " + x + "," + z);
        columns[index] = runs;
        total += runs.length;
    }

    @Override
    public void column(int x, int z, int stride, ColumnSpans spans) {
        if (stride != 1) throw new IllegalStateException("采样步长不符 " + stride);
        // SeedGen 复用 ColumnSpans，回调内就要取完。它从维度底向上给 [bottom,top)，列段从最高格向下，底是绝对游戏坐标。
        int[] runs = new int[spans.count() * 3 + 6];
        int top = maxY - minY;
        int k = 0;
        boolean open = true;
        for (int i = spans.count() - 1; i >= 0; i--) {
            if (spans.top(i) != top || spans.bottom(i) >= top)
                throw new IllegalStateException("列不连续 " + x + "," + z + " 期望 " + top + " 实得 " + spans.top(i));
            int bottom = spans.bottom(i), biome = biome(spans.biome(i));
            BlockState state = spans.state(i);
            if (open && !state.m_60795_()) { // isAir
                open = false;
                if (state.m_60713_(Blocks.f_50127_) && top - bottom == 1 && i > 0 && isTree(spans.state(i - 1))) state = SNOW; // 树冠上那格整雪块换成一层雪
                else if (k > 0 && takesSnow(state, spans.biome(i), x, minY + top, z)) {
                    // 上面那段空气往上缩一格，让出雪层
                    runs[k - 3] = minY + top + 1;
                    k = push(runs, k, top, state(SNOW), biome);
                    if (state.m_61138_(BlockStateProperties.f_61451_)) { // hasProperty / SNOWY
                        BlockState snowy = state.m_61124_(BlockStateProperties.f_61451_, true); // setValue
                        k = push(runs, k, top - 1, state(snowy), biome);
                        top--;
                        if (bottom == top) continue;
                    }
                }
            }
            k = push(runs, k, bottom, state(state), biome);
            top = bottom;
        }
        put(x, z, Arrays.copyOf(runs, k));
    }

    private static final BlockState SNOW = Blocks.f_50125_.m_49966_(); // defaultBlockState：一层

    private int push(int[] runs, int k, int bottom, int state, int biome) {
        runs[k] = minY + bottom;
        runs[k + 1] = state;
        runs[k + 2] = biome;
        return k + 3;
    }

    private static boolean isTree(BlockState state) { return state.m_204336_(BlockTags.f_13035_) || state.m_204336_(BlockTags.f_13106_); } // LEAVES / LOGS

    // 同游戏的 freeze_top_layer：最高的挡路方块够冷、顶面是整面、不是冰
    private static boolean takesSnow(BlockState state, Holder<Biome> biome, int x, int y, int z) {
        BlockPos pos = new BlockPos(x, y, z);
        return state.m_280555_() && !state.m_204336_(BlockTags.f_215833_) // blocksMotion / SNOW_LAYER_CANNOT_SURVIVE_ON
            && Block.m_49918_(state.m_60742_(EmptyBlockGetter.INSTANCE, BlockPos.f_121853_, CollisionContext.m_82749_()), Direction.UP) // isFaceFull / getCollisionShape / ZERO / empty
            && biome.m_203334_().m_198904_(pos); // value / coldEnoughToSnow
    }

    public void write(Path dir, long seed) throws IOException {
        int[] counts = new int[columns.length];
        int[] data = new int[total];
        int offset = 0;
        for (int i = 0; i < columns.length; i++) {
            int[] runs = columns[i];
            if (runs == null) throw new IllegalStateException("缺列 " + x0 + "," + z0 + " #" + i);
            counts[i] = runs.length / 3;
            System.arraycopy(runs, 0, data, offset, runs.length);
            offset += runs.length;
        }
        CompoundTag tag = palettes.tag(seed, x0, z0);
        tag.m_128405_("minY", minY); // putInt
        tag.m_128405_("maxY", maxY);
        tag.m_128385_("counts", counts); // putIntArray
        tag.m_128385_("runs", data);
        NbtIo.m_128944_(tag, dir.resolve(x0 + "." + z0 + ".nbt").toFile()); // writeCompressed
    }
}
