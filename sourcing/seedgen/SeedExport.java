package mcanim.seedgen;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import mobius.voxyseedgen.terrain.SeedTerrain;
import mobius.voxyseedgen.terrain.TerrainSettings;
import mobius.voxyseedgen.terrain.WorldBasis;
import net.minecraft.core.registries.Registries;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.levelgen.NoiseBasedChunkGenerator;
import net.minecraft.world.level.levelgen.RandomState;
import net.minecraftforge.event.server.ServerStartedEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;

// 独立取材模组，随任务临时编译。只用 SeedGen 的地形接口，不装 Voxy 渲染器或 DH。
// seedgen/tiles.tsv 逐格取整列（烘包用），seedgen/scout.tsv 隔格取地面（选址用，可以换种子）。一次开服只放一份。
@Mod("animseedgen")
@Mod.EventBusSubscriber(modid = "animseedgen")
public final class SeedExport {
    private static final Path DIR = Path.of("seedgen");
    // 主世界取材关结构。草和花只在逐格取样时生成，粗级留给动画管线按同一份细节合并。
    private static final TerrainSettings FULL = new TerrainSettings(false, true, true, true);
    // 勘察只看地面和水面，不长树
    private static final TerrainSettings GROUND = new TerrainSettings(false, false, true, false);

    private interface Job { void run(ServerLevel level, List<String> lines) throws Exception; }
    private interface RowTask { void run(int row) throws Exception; }

    @SubscribeEvent
    public static void started(ServerStartedEvent event) {
        ServerLevel level = event.getServer().m_129783_(); // overworld
        start(level, DIR.resolve("tiles.tsv"), SeedExport::export);
        start(level, DIR.resolve("scout.tsv"), SeedExport::scout);
    }

    private static void start(ServerLevel level, Path job, Job task) {
        if (!Files.isRegularFile(job)) return;
        System.out.println("MCANIM_SEEDGEN_START");
        new Thread(() -> {
            try {
                task.run(level, Files.readAllLines(job));
                System.out.println("MCANIM_SEEDGEN_OK " + level.m_5736_()); // getSeaLevel
            } catch (Throwable error) {
                error.printStackTrace();
                System.out.println("MCANIM_SEEDGEN_ERROR " + error);
            }
        }, "mc-anim-seedgen").start();
    }

    // 首行：种子、线程数。其后每行一块的 x、z。
    private static void export(ServerLevel level, List<String> lines) throws Exception {
        String[] header = lines.get(0).split("\t");
        long seed = level.m_7328_(); // getSeed
        if (seed != Long.parseLong(header[0])) throw new IllegalStateException("种子不符 " + seed);
        long start = System.nanoTime();
        SeedTerrain terrain = SeedTerrain.createOrNull(level);
        if (terrain == null) throw new IllegalStateException("SeedGen 不支持这个世界生成器");
        long ready = System.nanoTime();
        System.out.printf("MCANIM_SEEDGEN_INIT %d ms，Y [%d,%d)%n", (ready - start) / 1000000, terrain.minY(), terrain.maxY());
        var done = new AtomicInteger();
        parallel(Integer.parseInt(header[1]), 1, lines.size(), row -> {
            String[] coords = lines.get(row).split("\t");
            int x = Integer.parseInt(coords[0]), z = Integer.parseInt(coords[1]);
            Tile tile = new Tile(x, z, terrain.minY(), terrain.maxY());
            if (!terrain.buildTile(x, z, Tile.SIDE, 1, FULL, tile))
                throw new IllegalStateException("生成失败 " + x + "," + z);
            tile.write(DIR, seed);
            int count = done.incrementAndGet();
            if (count % 128 == 0 || count == lines.size() - 1)
                System.out.printf("MCANIM_SEEDGEN_TILES %d/%d %d ms%n", count, lines.size() - 1, (System.nanoTime() - ready) / 1000000);
        });
    }

    // 首行：线程数、步长。其后每行一块的种子、x、z，同一个种子的挨着写。
    private static void scout(ServerLevel level, List<String> lines) throws Exception {
        String[] header = lines.get(0).split("\t");
        int threads = Integer.parseInt(header[0]), stride = Integer.parseInt(header[1]);
        // SeedGen 的地表规则、树表是按种子现读的静态表，一次只伺候一个种子：种子逐个跑，种子里再并行。
        for (int from = 1, to; from < lines.size(); from = to) {
            long start = System.nanoTime();
            long seed = Long.parseLong(lines.get(from).split("\t")[0]);
            for (to = from; to < lines.size() && Long.parseLong(lines.get(to).split("\t")[0]) == seed;) to++;
            SeedTerrain terrain = SeedTerrain.createOrNull(basis(level, seed));
            if (terrain == null) throw new IllegalStateException("SeedGen 不支持这个世界生成器");
            parallel(threads, from, to, row -> {
                String[] coords = lines.get(row).split("\t");
                ScoutTile tile = new ScoutTile(Integer.parseInt(coords[1]), Integer.parseInt(coords[2]), stride, terrain.minY());
                if (!terrain.buildTile(tile.x0, tile.z0, ScoutTile.SIDE * stride, stride, GROUND, tile))
                    throw new IllegalStateException("生成失败 " + lines.get(row));
                tile.write(DIR, seed);
            });
            System.out.printf("MCANIM_SEEDGEN_SCOUT 种子 %d，%d 块，%d ms%n", seed, to - from, (System.nanoTime() - start) / 1000000);
        }
    }

    /** 同一套世界生成设置换一个种子。噪声只跟 RandomState 走，生成器本身和种子无关。 */
    private static WorldBasis basis(ServerLevel level, long seed) {
        WorldBasis own = WorldBasis.of(level);
        if (own == null || seed == own.seed()) return own;
        RandomState random = RandomState.m_255302_(own.settings(), own.registries().m_255025_(Registries.f_256865_), seed); // create / lookupOrThrow(NOISE)
        return new WorldBasis(own.dimension(), seed, own.registries(), (NoiseBasedChunkGenerator) own.generator(), random, level);
    }

    // SeedTerrain 内部按线程保存采样器。每个工人只领下一行，不一次排几万个任务。
    private static void parallel(int threads, int from, int to, RowTask task) throws Exception {
        var pool = Executors.newFixedThreadPool(threads);
        var next = new AtomicInteger(from);
        var workers = new ExecutorCompletionService<Void>(pool);
        try {
            for (int i = 0; i < threads; i++) workers.submit(() -> {
                for (int row; !Thread.currentThread().isInterrupted() && (row = next.getAndIncrement()) < to;) task.run(row);
                return null;
            });
            for (int i = 0; i < threads; i++) workers.take().get();
        } finally {
            pool.shutdownNow();
        }
    }
}
