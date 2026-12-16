package mcanim.seedgen;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import mobius.voxyseedgen.terrain.SeedTerrain;
import mobius.voxyseedgen.terrain.TerrainSettings;
import net.minecraft.server.level.ServerLevel;
import net.minecraftforge.event.server.ServerStartedEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;

// 独立取材模组，随任务临时编译。只用 SeedGen 的地形接口，不装 Voxy 渲染器或 DH。
@Mod("animseedgen")
@Mod.EventBusSubscriber(modid = "animseedgen")
public final class SeedExport {
    private static final Path DIR = Path.of("seedgen");
    // 主世界取材关结构。草和花只在逐格取样时生成，粗级留给动画管线按同一份细节合并。
    private static final TerrainSettings SETTINGS = new TerrainSettings(false, true, true, true);

    @SubscribeEvent
    public static void started(ServerStartedEvent event) {
        Path job = DIR.resolve("tiles.tsv");
        if (!Files.isRegularFile(job)) return;
        System.out.println("MCANIM_SEEDGEN_START");
        ServerLevel level = event.getServer().m_129783_(); // overworld
        new Thread(() -> {
            try {
                export(level, job);
                System.out.println("MCANIM_SEEDGEN_OK " + level.m_5736_()); // getSeaLevel
            } catch (Throwable error) {
                error.printStackTrace();
                System.out.println("MCANIM_SEEDGEN_ERROR " + error);
            }
        }, "mc-anim-seedgen").start();
    }

    private static void export(ServerLevel level, Path job) throws Exception {
        var lines = Files.readAllLines(job);
        String[] header = lines.get(0).split("\t");
        long seed = level.m_7328_(); // getSeed
        if (seed != Long.parseLong(header[0])) throw new IllegalStateException("种子不符 " + seed);
        int threads = Integer.parseInt(header[1]);
        long start = System.nanoTime();
        SeedTerrain terrain = SeedTerrain.createOrNull(level);
        if (terrain == null) throw new IllegalStateException("SeedGen 不支持这个世界生成器");
        long ready = System.nanoTime();
        System.out.printf("MCANIM_SEEDGEN_INIT %d ms，Y [%d,%d)%n", (ready - start) / 1000000, terrain.minY(), terrain.maxY());
        // SeedTerrain 内部按线程保存采样器。每个工人只领下一块，不一次排几万个任务。
        var pool = Executors.newFixedThreadPool(threads);
        var next = new AtomicInteger(1);
        var done = new AtomicInteger();
        var workers = new java.util.concurrent.ExecutorCompletionService<Void>(pool);
        try {
            for (int i = 0; i < threads; i++) workers.submit(() -> {
                for (int row; !Thread.currentThread().isInterrupted() && (row = next.getAndIncrement()) < lines.size();) {
                    String[] coords = lines.get(row).split("\t");
                    int x = Integer.parseInt(coords[0]), z = Integer.parseInt(coords[1]);
                    Tile tile = new Tile(x, z, terrain);
                    if (!terrain.buildTile(x, z, Tile.SIDE, 1, SETTINGS, tile))
                        throw new IllegalStateException("生成失败 " + x + "," + z);
                    tile.write(DIR, seed);
                    int count = done.incrementAndGet();
                    if (count % 128 == 0 || count == lines.size() - 1)
                        System.out.printf("MCANIM_SEEDGEN_TILES %d/%d %d ms%n", count, lines.size() - 1, (System.nanoTime() - ready) / 1000000);
                }
                return null;
            });
            for (int i = 0; i < threads; i++) workers.take().get();
        } finally {
            pool.shutdownNow();
        }
    }
}
