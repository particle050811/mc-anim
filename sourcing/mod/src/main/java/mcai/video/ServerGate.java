package mcai.video;

import com.mojang.logging.LogUtils;
import org.slf4j.Logger;

import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.LockSupport;

/**
 * 录像时让集成服务端跟着画面的钟走（逐帧录，和 mc-anim 出片一样不看墙上时间）：服务端不再按墙钟每 50ms 一刻，
 * 而是客户端每走完一刻的画面时间才放行一刻（MinecraftServerMixin 改 haveTime），客户端等这一刻跑完、包发出来再接着画。
 * 这样一帧画多久都行，片子里的时间始终是 1 秒 20 刻；4K 一帧几十毫秒、服务端偶尔卡一下也不会快放或丢帧。
 * 这里只放计数和开关，不引用客户端类：专用服务端上 mixin 也会加载它（只是永远不开闸）。
 */
public final class ServerGate {
    private static final Logger LOG = LogUtils.getLogger();
    /** 等服务端跑完一刻的上限。区块生成、自动存盘偶尔要一两秒；超过就当服务端卡死，放开这一刻免得游戏跟着卡住 */
    private static final long WAIT_LIMIT_NANOS = TimeUnit.SECONDS.toNanos(20);

    /** 服务端 runServer 每次调 tickServer 之前加一、之后加一（暂停时 tickServer 不跑世界，照样算一刻，免得客户端干等） */
    public static final AtomicLong started = new AtomicLong();
    public static final AtomicLong done = new AtomicLong();
    /** 客户端放行到第几刻 */
    public static final AtomicLong granted = new AtomicLong();
    public static volatile boolean gated;

    private ServerGate() {
    }

    /** 渲染线程上开闸：从服务端已经开始的那一刻算起，不再自己走 */
    public static void begin() {
        granted.set(started.get());
        gated = true;
    }

    public static void end() {
        gated = false;
    }

    /** 渲染线程：放行 n 刻并等服务端跑完。返回实际等了多少纳秒（统计用） */
    public static long runTicks(int n) {
        if (!gated || n <= 0) return 0;
        long target = granted.addAndGet(n);
        long t0 = System.nanoTime();
        while (done.get() < target) {
            if (!gated) break;
            if (System.nanoTime() - t0 > WAIT_LIMIT_NANOS) {
                LOG.warn("[mcai] 录像：等服务端跑第 {} 刻等了 {} 秒还没完，先放开这一刻（片子里这里可能会跳一下）", target, WAIT_LIMIT_NANOS / 1_000_000_000L);
                granted.set(Math.max(granted.get(), started.get()));
                break;
            }
            LockSupport.parkNanos(20_000);
        }
        return System.nanoTime() - t0;
    }

    /** 服务端线程（haveTime）：闸开着时，还有没放行的刻就接着等（期间照常处理任务、加载区块） */
    public static boolean shouldWait() {
        return started.get() >= granted.get();
    }
}
