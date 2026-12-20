package mcanim.seedgen;

import java.io.IOException;
import java.nio.file.Path;
import java.util.IdentityHashMap;
import java.util.Map;

import mobius.voxyseedgen.terrain.ColumnSpans;
import mobius.voxyseedgen.terrain.SeedTerrain;
import net.minecraft.core.Holder;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.nbt.ListTag;
import net.minecraft.nbt.NbtIo;
import net.minecraft.nbt.NbtUtils;
import net.minecraft.nbt.StringTag;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.state.BlockState;

// 每个任务独占一块。SeedGen 会复用 ColumnSpans，回调内就要取完。
// 用服务端自带的 SRG 类编译，方法旁标 Mojmap 名。不把取样结果伪装成可玩的 .mca。
final class Tile implements SeedTerrain.ColumnSink {
    static final int SIDE = 64;
    private final int x0, z0, minY, maxY;
    private final int[][] columns = new int[SIDE * SIDE][];
    private final Map<BlockState, Integer> states = new IdentityHashMap<>();
    private final Map<Holder<Biome>, Integer> biomes = new IdentityHashMap<>();
    private final ListTag palette = new ListTag();
    private final ListTag biomeNames = new ListTag();
    private int total;

    Tile(int x0, int z0, SeedTerrain terrain) {
        this.x0 = x0;
        this.z0 = z0;
        minY = terrain.minY();
        maxY = terrain.maxY();
    }

    @Override public boolean wantsChunk(int cx, int cz) { return true; }
    @Override public void chunkFinished(int cx, int cz) {}

    private int stateId(BlockState state) {
        int id = palette.size();
        palette.add(NbtUtils.m_129202_(state)); // writeBlockState，和存档用同一套 Name / Properties
        return id;
    }

    private int biomeId(Holder<Biome> biome) {
        int id = biomeNames.size();
        String name = biome.m_203543_().orElseThrow().m_135782_().toString(); // unwrapKey / location
        biomeNames.add(StringTag.m_129297_(name)); // valueOf
        return id;
    }

    @Override
    public void column(int x, int z, int stride, ColumnSpans spans) {
        if (stride != 1 || x < x0 || x >= x0 + SIDE || z < z0 || z >= z0 + SIDE)
            throw new IllegalStateException("采样步长或范围不符 " + x + "," + z);
        int index = (z - z0) * SIDE + (x - x0);
        if (columns[index] != null) throw new IllegalStateException("重复列 " + x + "," + z);
        int[] runs = new int[spans.count() * 3];
        // SeedGen 从维度底向上给 [bottom,top)，列段从最高格向下，底是绝对游戏坐标。
        int top = maxY - minY;
        int k = 0;
        for (int i = spans.count() - 1; i >= 0; i--) {
            if (spans.top(i) != top || spans.bottom(i) >= top)
                throw new IllegalStateException("列不连续 " + x + "," + z + " 期望 " + top + " 实得 " + spans.top(i));
            top = spans.bottom(i);
            runs[k++] = minY + top;
            runs[k++] = states.computeIfAbsent(spans.state(i), this::stateId);
            runs[k++] = biomes.computeIfAbsent(spans.biome(i), this::biomeId);
        }
        if (top != 0) throw new IllegalStateException("缺列底 " + x + "," + z);
        columns[index] = runs;
        total += runs.length;
    }

    void write(Path dir, long seed) throws IOException {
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
        CompoundTag tag = new CompoundTag();
        tag.m_128356_("seed", seed); // putLong
        tag.m_128405_("x", x0); // putInt
        tag.m_128405_("z", z0);
        tag.m_128405_("minY", minY);
        tag.m_128405_("maxY", maxY);
        tag.m_128365_("palette", palette); // put
        tag.m_128365_("biomes", biomeNames);
        tag.m_128385_("counts", counts); // putIntArray
        tag.m_128385_("runs", data);
        NbtIo.m_128944_(tag, dir.resolve(x0 + "." + z0 + ".nbt").toFile()); // writeCompressed
    }
}
