package mcanim.flesh;

import java.nio.file.Files;
import java.nio.file.Path;

import com.google.gson.Gson;
import net.minecraft.server.level.ServerLevel;
import net.minecraftforge.event.TickEvent;
import net.minecraftforge.event.server.ServerStartedEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;

// 独立取材模组，随任务临时编译。专用服没有玩家，强加载的区块不给随机刻，血肉重铸的脉络一格都不长；
// 这里在服务端线程里直接给脉络发随机刻，规则全是模组自己的，只是不等时间。
// 顺序：近处区块生成完 → 存一份没长血肉的列 → 种温床、一刻长一轮 → 落酸液、等流平 → 再存一份长成的列。
@Mod("animflesh")
@Mod.EventBusSubscriber(modid = "animflesh")
public final class FleshExport {
    private static final Path DIR = Path.of("flesh");
    /** 酸液落下以后等多少刻：流到头要二三十格 × 每格几刻，留够 */
    private static final int SETTLE_TICKS = 200;
    private static Job job;
    private static NearChunks near;
    private static Growth growth;
    private static long startedAt;
    private static int settled;

    @SubscribeEvent
    public static void started(ServerStartedEvent event) throws Exception {
        Path file = DIR.resolve("job.json");
        if (!Files.isRegularFile(file)) return;
        System.out.println("MCANIM_FLESH_START");
        job = new Gson().fromJson(Files.readString(file), Job.class);
        ServerLevel level = event.getServer().m_129783_(); // overworld
        near = new NearChunks(level, job.near());
        near.request();
        startedAt = System.nanoTime();
    }

    @SubscribeEvent
    public static void tick(TickEvent.ServerTickEvent event) {
        if (job == null || event.phase != TickEvent.Phase.END) return;
        try {
            if (growth == null) {
                if (!near.ready()) return;
                near.write(DIR.resolve("before"), job.threads());
                growth = new Growth(near, job);
                System.out.printf("MCANIM_FLESH_NEAR %d 个区块生成完，%d ms%n", near.count(), (System.nanoTime() - startedAt) / 1000000);
                startedAt = System.nanoTime();
                return;
            }
            // 一个服务端刻只长一轮：原生花射出的浆果跟着刻飞，轮和刻锁在一起，机器快慢就不影响它落在哪
            if (growth.round() < job.rounds()) {
                growth.step();
                if (growth.round() % 50 == 0) System.out.printf("MCANIM_FLESH_ROUND %d，%s，%d ms%n", growth.round(), growth.report(), (System.nanoTime() - startedAt) / 1000000);
                return;
            }
            if (growth.flying()) return;
            if (settled == 0) growth.pour();
            if (settled++ < SETTLE_TICKS) return;
            near.write(DIR.resolve("grown"), job.threads());
            growth.writeShapes(DIR.resolve("spheres.tsv"));
            System.out.printf("MCANIM_FLESH_OK %d 轮，%s，%d ms%n", growth.round(), growth.report(), (System.nanoTime() - startedAt) / 1000000);
            job = null;
        } catch (Throwable error) {
            job = null;
            error.printStackTrace();
            System.out.println("MCANIM_FLESH_ERROR " + error);
        }
    }
}
