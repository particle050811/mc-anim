package mcanim.seedgen;

import java.io.IOException;
import java.nio.file.Path;

import mobius.voxyseedgen.terrain.ColumnSpans;
import mobius.voxyseedgen.terrain.SeedTerrain;
import net.minecraft.core.Holder;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.nbt.NbtIo;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.state.BlockState;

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
        int[] runs = new int[spans.count() * 3];
        int top = maxY - minY;
        int k = 0;
        for (int i = spans.count() - 1; i >= 0; i--) {
            if (spans.top(i) != top || spans.bottom(i) >= top)
                throw new IllegalStateException("列不连续 " + x + "," + z + " 期望 " + top + " 实得 " + spans.top(i));
            top = spans.bottom(i);
            runs[k++] = minY + top;
            runs[k++] = state(spans.state(i));
            runs[k++] = biome(spans.biome(i));
        }
        put(x, z, runs);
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
