package mcai;

import com.mojang.blaze3d.platform.InputConstants;
import mcai.mixin.KeyMappingAccessor;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.util.Mth;
import net.minecraftforge.client.event.InputEvent;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.event.TickEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import org.lwjgl.glfw.GLFW;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * 像玩家一样操作的测试通道（press、look、wait、slot 用）：直接改 KeyMapping 的按下状态和点击计数、改玩家朝向，
 * 不走 GLFW 的键盘鼠标入口，所以窗口隐藏、输入锁定（{@link Input}）时照样生效，不用把窗口弹到前台。
 * 按下、松开时照真键的顺序补发 Forge 的输入事件（InputEvent.Key / MouseButton），在事件里读按键的模组也收得到。
 * 客户端刻数也在这里数：按住几刻、转几刻、等几刻都按它算。held、turn 只在渲染线程上读写（事件和 Game.onClient 的任务都在那）。
 */
public final class PlayerInput {
    /** 已经跑完的客户端刻数，ClientTickEvent 的 END 加一。HTTP 线程读它等刻，所以 volatile */
    private static volatile long ticks;
    /** mcai 按着、到点要自动松开的键 */
    private static final Map<KeyMapping, Hold> held = new HashMap<>();
    /** 正在进行的平滑转向，没有就是 null */
    private static Turn turn;

    /** 第 releaseAt 刻末松开；done 在松开时给出实际按住了几刻 */
    private record Hold(long pressedAt, long releaseAt, CompletableFuture<Long> done) {
    }

    private record Turn(float fromYaw, float fromPitch, float toYaw, float toPitch, long startTick, int duration, CompletableFuture<Void> done) {
    }

    /** 不在映射名单里、又常用的短名。其余短名都是去掉 key. 的映射名（attack、use、jump、sneak、inventory、hotbar.1……） */
    private static final Map<String, String> ALIASES = Map.of(
            "swap", "key.swapOffhand",
            "offhand", "key.swapOffhand",
            "pick", "key.pickItem",
            "perspective", "key.togglePerspective");

    private PlayerInput() {
    }

    public static long ticks() {
        return ticks;
    }

    /** 按名字找按键映射：先认完整名（key.avaritia_ascension.cycle_lock），再认短名（attack = key.attack）。找不到就列出名字里带这段的 */
    public static KeyMapping find(String name) {
        KeyMapping[] all = Minecraft.getInstance().options.keyMappings;
        String full = ALIASES.getOrDefault(name, name);
        for (KeyMapping k : all) if (k.getName().equals(full)) return k;
        for (KeyMapping k : all) if (k.getName().equals("key." + full)) return k;
        List<String> near = new ArrayList<>();
        for (KeyMapping k : all) if (k.getName().toLowerCase().contains(name.toLowerCase())) near.add(k.getName());
        throw new ActionException("没有按键映射「" + name + "」" + (near.isEmpty() ? "" : "，名字里带这段的：" + near)
                + "（短名是映射名去掉 key.，如 attack、use、sneak、hotbar.1；模组的写完整名，options.txt 里 key_ 开头的行就是全部映射）");
    }

    /** press 的结果：canceled = 鼠标键的 Pre 事件被模组取消（真鼠标这时也不算按下）；released 在自动松开时完成，一直按着的是 null */
    public record Pressed(boolean canceled, CompletableFuture<Long> released) {
    }

    /**
     * 按下：按下状态置真、点击计数加一（和真键按下一次一样，游戏下一刻 consumeClick 时才触发攻击、使用、开背包），再发输入事件。
     * releaseAfter 刻之后的刻末自动松开；releaseAfter ≤ 0 表示一直按着，等 press state=up。
     */
    public static Pressed press(KeyMapping key, int releaseAfter) {
        Hold old = held.remove(key);
        if (old != null) old.done.complete(ticks - old.pressedAt);
        if (mousePreCanceled(key, GLFW.GLFW_PRESS)) return new Pressed(true, null);
        key.setDown(true);
        KeyMappingAccessor a = (KeyMappingAccessor) key;
        a.mcai$setClickCount(a.mcai$getClickCount() + 1);
        fireInput(key, GLFW.GLFW_PRESS);
        if (releaseAfter <= 0) return new Pressed(false, null);
        Hold h = new Hold(ticks, ticks + releaseAfter, new CompletableFuture<>());
        held.put(key, h);
        return new Pressed(false, h.done);
    }

    /** 松开，并取消还没到点的自动松开。点击计数不清：真键松开时也不清，攒着的那次点击照样会在下一刻触发 */
    public static void release(KeyMapping key) {
        Hold h = held.remove(key);
        releaseNow(key);
        if (h != null) h.done.complete(ticks - h.pressedAt);
    }

    /** 松开不看 Pre 有没有被取消：取消了照真鼠标会一直按着，测试通道宁可松开，免得键卡住 */
    private static void releaseNow(KeyMapping key) {
        mousePreCanceled(key, GLFW.GLFW_RELEASE);
        key.setDown(false);
        fireInput(key, GLFW.GLFW_RELEASE);
    }

    /** 照 MouseHandler.onPress：鼠标键先发可取消的 InputEvent.MouseButton.Pre。返回是否被取消；不是鼠标键返回 false */
    private static boolean mousePreCanceled(KeyMapping key, int action) {
        InputConstants.Key k = key.getKey();
        return !key.isUnbound() && k.getType() == InputConstants.Type.MOUSE
                && MinecraftForge.EVENT_BUS.post(new InputEvent.MouseButton.Pre(k.getValue(), action, 0));
    }

    /**
     * 照 KeyboardHandler.keyPress、MouseHandler.onPress 在改完按键映射之后发的事件：键盘键发 InputEvent.Key，鼠标键发 MouseButton.Post。
     * 有的模组在 InputEvent.Key 里 consumeClick（天境的饰品栏键就是），只改按键映射它们收不到。没绑键的映射真人也按不出来，不发
     */
    private static void fireInput(KeyMapping key, int action) {
        if (key.isUnbound()) return;
        InputConstants.Key k = key.getKey();
        switch (k.getType()) {
            case KEYSYM -> MinecraftForge.EVENT_BUS.post(new InputEvent.Key(k.getValue(), GLFW.glfwGetKeyScancode(k.getValue()), action, 0));
            case SCANCODE -> MinecraftForge.EVENT_BUS.post(new InputEvent.Key(GLFW.GLFW_KEY_UNKNOWN, k.getValue(), action, 0));
            case MOUSE -> MinecraftForge.EVENT_BUS.post(new InputEvent.MouseButton.Post(k.getValue(), action, 0));
        }
    }

    /**
     * 转向 yaw、pitch：duration ≤ 0 当场转到，否则从下一刻起 duration 刻内匀速转过去，future 在最后一刻的刻末完成。
     * 水平走最短的方向（转 270° 会变成反向转 90°）。新的转向会顶掉还没转完的。
     */
    public static CompletableFuture<Void> turn(float yaw, float pitch, int duration) {
        LocalPlayer p = Minecraft.getInstance().player;
        if (p == null) throw new ActionException("还没进入世界");
        if (turn != null) turn.done.complete(null);
        turn = null;
        float toYaw = p.getYRot() + Mth.wrapDegrees(yaw - p.getYRot());
        float toPitch = Mth.clamp(pitch, -90, 90);
        if (duration <= 0) {
            apply(p, toYaw, toPitch);
            return CompletableFuture.completedFuture(null);
        }
        turn = new Turn(p.getYRot(), p.getXRot(), toYaw, toPitch, ticks, duration, new CompletableFuture<>());
        return turn.done;
    }

    /** 照 Entity.turn（鼠标转视角走的那个）：当前朝向和上一刻的朝向挪同样多，第三人称的插值不会往回弹 */
    private static void apply(LocalPlayer p, float yaw, float pitch) {
        float dy = yaw - p.getYRot(), dx = pitch - p.getXRot();
        p.setYRot(yaw);
        p.setXRot(pitch);
        p.yRotO += dy;
        p.xRotO = Mth.clamp(p.xRotO + dx, -90, 90);
        if (p.getVehicle() != null) p.getVehicle().onPassengerTurned(p);
    }

    private static void applyTurn(LocalPlayer p, float progress) {
        float t = Math.min(1f, progress);
        apply(p, Mth.lerp(t, turn.fromYaw, turn.toYaw), Mth.lerp(t, turn.fromPitch, turn.toPitch));
    }

    /** 刻开头：先把这一刻该到的朝向摆好，游戏随后的选中方块（pick）、按键处理、给服务端发朝向用的都是它 */
    @SubscribeEvent
    public static void onClientTick(TickEvent.ClientTickEvent e) {
        if (e.phase == TickEvent.Phase.START) {
            if (turn == null) return;
            LocalPlayer p = Minecraft.getInstance().player;
            if (p == null) {
                turn.done.completeExceptionally(new ActionException("转向途中玩家没了（退出世界、换维度或重生）"));
                turn = null;
                return;
            }
            applyTurn(p, (float) (ticks - turn.startTick + 1) / turn.duration);
            return;
        }
        ticks++;
        if (turn != null && ticks - turn.startTick >= turn.duration) {
            turn.done.complete(null);
            turn = null;
        }
        for (Iterator<Map.Entry<KeyMapping, Hold>> it = held.entrySet().iterator(); it.hasNext(); ) {
            Map.Entry<KeyMapping, Hold> en = it.next();
            if (ticks < en.getValue().releaseAt) continue;
            it.remove();
            releaseNow(en.getKey());
            en.getValue().done.complete(ticks - en.getValue().pressedAt);
        }
    }

    /** 每帧再按刻内的进度补一次，画面上是连续转过去的（和鼠标一样每帧都动），不是每秒跳 20 下 */
    @SubscribeEvent
    public static void onRenderTick(TickEvent.RenderTickEvent e) {
        if (e.phase != TickEvent.Phase.START || turn == null) return;
        LocalPlayer p = Minecraft.getInstance().player;
        if (p != null) applyTurn(p, (ticks - turn.startTick + e.renderTickTime) / turn.duration);
    }

    /** HTTP 线程上调：等到客户端刻数到 target。按每刻 200ms（4 倍余量）再加 30 秒算上限，游戏卡死不会一直等 */
    public static void awaitTick(long target) throws InterruptedException {
        long deadline = System.currentTimeMillis() + Math.max(0, target - ticks) * 200L + 30_000;
        while (ticks < target) {
            if (System.currentTimeMillis() > deadline) {
                throw new ActionException("等客户端刻等超时：到了第 " + ticks + " 刻，要等到第 " + target + " 刻（游戏卡住了？）");
            }
            Thread.sleep(5);
        }
    }

    /** 等 future 完成，上限同 awaitTick：每刻 200ms 再加 30 秒 */
    public static <T> T await(CompletableFuture<T> f, int ticksExpected) throws Exception {
        try {
            return f.get(ticksExpected * 200L + 30_000, java.util.concurrent.TimeUnit.MILLISECONDS);
        } catch (java.util.concurrent.TimeoutException e) {
            throw new ActionException("等了 " + ticksExpected + " 刻的 4 倍还没完成（游戏卡住了？）");
        } catch (java.util.concurrent.ExecutionException e) {
            if (e.getCause() instanceof Exception cause) throw cause;
            throw e;
        }
    }
}
