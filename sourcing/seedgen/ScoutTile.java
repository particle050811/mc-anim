package mcanim.seedgen;

import java.io.IOException;
import java.nio.file.Path;

import mobius.voxyseedgen.terrain.ColumnSpans;
import mobius.voxyseedgen.terrain.SeedTerrain;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.nbt.NbtIo;
import net.minecraft.world.level.block.state.BlockState;

// 勘察用的一块：64 × 64 个取样点，隔 stride 格取一列，每列只留最高的非空气方块（水面、冰面算在内）。
final class ScoutTile implements SeedTerrain.ColumnSink {
    static final int SIDE = 64;
    final int x0, z0;
    private final int stride, minY;
    private final int[] heights = new int[SIDE * SIDE], states = new int[SIDE * SIDE], biomes = new int[SIDE * SIDE];
    private final Palettes palettes = new Palettes();
    private int filled;

    ScoutTile(int x0, int z0, int stride, int minY) {
        this.x0 = x0;
        this.z0 = z0;
        this.stride = stride;
        this.minY = minY;
    }

    @Override public boolean wantsChunk(int cx, int cz) { return true; }
    @Override public void chunkFinished(int cx, int cz) {}

    @Override
    public void column(int x, int z, int step, ColumnSpans spans) {
        int i = spans.count() - 1;
        while (i > 0 && spans.state(i).m_60795_()) i--; // isAir
        BlockState state = spans.state(i);
        int index = (z - z0) / stride * SIDE + (x - x0) / stride;
        heights[index] = minY + spans.top(i) - 1;
        states[index] = palettes.state(state);
        biomes[index] = palettes.biome(spans.biome(i));
        filled++;
    }

    void write(Path dir, long seed) throws IOException {
        if (filled != SIDE * SIDE) throw new IllegalStateException("缺列 " + x0 + "," + z0 + "，只有 " + filled);
        CompoundTag tag = palettes.tag(seed, x0, z0);
        tag.m_128405_("stride", stride); // putInt
        tag.m_128385_("heights", heights); // putIntArray
        tag.m_128385_("states", states);
        tag.m_128385_("biomeIds", biomes);
        NbtIo.m_128944_(tag, dir.resolve(seed + "." + x0 + "." + z0 + ".nbt").toFile()); // writeCompressed
    }
}
