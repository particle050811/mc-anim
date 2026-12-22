package mcanim.flesh;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import mcanim.seedgen.Tile;
import net.minecraft.core.Holder;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.LevelChunk;
import net.minecraft.world.level.chunk.LevelChunkSection;

/** 近处的真实区块：强加载、等生成完、按 64 × 64 一块写出整列（格式同 SeedGen 的 Tile）。 */
final class NearChunks {
    final ServerLevel level;
    final int x0, z0, x1, z1;

    /** near = [x0, z0, x1, z1]，两端都含，x0、z0 和 x1 + 1、z1 + 1 对齐 64 */
    NearChunks(ServerLevel level, int[] near) {
        this.level = level;
        x0 = near[0];
        z0 = near[1];
        x1 = near[2];
        z1 = near[3];
    }

    int count() { return ((x1 + 1 - x0) >> 4) * ((z1 + 1 - z0) >> 4); }

    // 四周多要一圈：脉络的随机刻要邻近 2 格都加载着
    void request() {
        for (int cx = (x0 >> 4) - 1; cx <= (x1 >> 4) + 1; cx++)
            for (int cz = (z0 >> 4) - 1; cz <= (z1 >> 4) + 1; cz++) level.m_8602_(cx, cz, true); // setChunkForced
    }

    boolean ready() {
        for (int cx = (x0 >> 4) - 1; cx <= (x1 >> 4) + 1; cx++)
            for (int cz = (z0 >> 4) - 1; cz <= (z1 >> 4) + 1; cz++) if (!level.m_7232_(cx, cz)) return false; // hasChunk
        return true;
    }

    LevelChunk[] chunks() {
        LevelChunk[] all = new LevelChunk[count()];
        int k = 0;
        for (int cx = x0 >> 4; cx <= x1 >> 4; cx++)
            for (int cz = z0 >> 4; cz <= z1 >> 4; cz++) all[k++] = level.m_6325_(cx, cz); // getChunk
        return all;
    }

    // 主线程等在这里，区块不会变，几个线程只读
    void write(Path dir, int threads) throws Exception {
        Files.createDirectories(dir);
        long seed = level.m_7328_(); // getSeed
        var pool = Executors.newFixedThreadPool(threads);
        try {
            var tasks = new ArrayList<Callable<Void>>();
            for (int x = x0; x <= x1; x += Tile.SIDE)
                for (int z = z0; z <= z1; z += Tile.SIDE) {
                    int tx = x, tz = z;
                    LevelChunk[] parts = new LevelChunk[16];
                    for (int i = 0; i < 16; i++) parts[i] = level.m_6325_((x >> 4) + (i & 3), (z >> 4) + (i >> 2));
                    tasks.add(() -> {
                        tile(tx, tz, parts).write(dir, seed);
                        return null;
                    });
                }
            for (Future<Void> f : pool.invokeAll(tasks)) f.get();
        } finally {
            pool.shutdownNow();
        }
    }

    private Tile tile(int tx, int tz, LevelChunk[] parts) {
        int minY = level.m_141937_(), maxY = level.m_151558_(); // getMinBuildHeight / getMaxBuildHeight
        Tile tile = new Tile(tx, tz, minY, maxY);
        int[] runs = new int[(maxY - minY) * 3];
        for (int dz = 0; dz < Tile.SIDE; dz++)
            for (int dx = 0; dx < Tile.SIDE; dx++) {
                LevelChunkSection[] sections = parts[(dz >> 4) * 4 + (dx >> 4)].m_7103_(); // getSections
                int n = 0;
                BlockState state = null;
                Holder<Biome> biome = null;
                for (int y = maxY - 1; y >= minY; y--) {
                    LevelChunkSection section = sections[(y - minY) >> 4];
                    BlockState s = section.m_62982_(dx & 15, y & 15, dz & 15); // getBlockState
                    Holder<Biome> b = section.m_204433_((dx & 15) >> 2, (y & 15) >> 2, (dz & 15) >> 2); // getNoiseBiome
                    if (s != state || b != biome) {
                        if (n > 0) runs[n - 3] = y + 1;
                        runs[n + 1] = tile.state(state = s);
                        runs[n + 2] = tile.biome(biome = b);
                        n += 3;
                    }
                }
                runs[n - 3] = minY;
                tile.put(tx + dx, tz + dz, java.util.Arrays.copyOf(runs, n));
            }
        return tile;
    }
}
