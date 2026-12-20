package mcai.action;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import mcai.Action;
import mcai.ActionException;
import mcai.Args;
import mcai.Freeze;
import mcai.Game;
import mcai.PlayerInput;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;

import java.util.List;

/**
 * 像玩家一样按键（测试用通道，见 PlayerInput）。和 key 的区别：key 走真实键盘入口，输入锁定时被挡；这里直接改按键映射、补发 Forge 输入事件，锁着也生效。
 * 坑：游戏只在没开界面时处理按键映射，界面里的输入用 ui、slot；原版按住左键连续挖方块要求鼠标被游戏抓住（Minecraft.continueAttack），
 * 输入锁定时鼠标不会被抓，所以按住 attack 只有按下那一下（startAttack）生效，挖不动要好几下的方块（12-14 实测：按住 40 刻泥土不掉）。
 * 自己读 keyAttack.isDown() 的模组不受影响。原版写死的键（F3、F5、ESC）不经过按键映射，按不出来。
 */
public class PressAction implements Action {
    public String name() {
        return "press";
    }

    public String doc() {
        return "像玩家一样按键：直接设按键映射的按下状态和点击计数（并补发 Forge 的 InputEvent），不走键盘入口，窗口隐藏、输入锁定时也生效（测试用）。"
                + "state=down 按住（不给 ticks 就一直按到 state=up）/ up 松开 / tap 点一下；给了 ticks 就按住这么多个客户端刻后自动松开，松开了才返回。"
                + "只在没开界面时生效（界面里用 ui、slot）；按住 attack 不会连续挖方块（要鼠标被抓住，见 MANUAL）";
    }

    public List<Param> params() {
        return List.of(
                Param.must("key", "按键映射", "短名 attack、use、jump、sneak、sprint、forward、back、left、right、inventory、drop、swap、pick、hotbar.1～hotbar.9 等（映射名去掉 key.），"
                        + "或任意映射的完整名，如 key.avaritia_ascension.cycle_lock"),
                Param.must("state", "down|up|tap", "down 按住，up 松开，tap 点一下（按住 1 刻，给了 ticks 就按住 ticks 刻）"),
                Param.opt("ticks", "刻数", "按住多少个客户端刻（每秒 20 刻）后自动松开，松开后才返回"));
    }

    public Where where() {
        // 要等客户端刻，不能占住渲染线程；按、松在渲染线程上做，等在 HTTP 线程上
        return Where.HTTP;
    }

    public JsonElement run(Args args) throws Exception {
        String state = args.str("state");
        if (!List.of("down", "up", "tap").contains(state)) throw new ActionException("state 只能是 down、up、tap，收到 " + state);
        int ticks = args.has("ticks") ? (int) args.num("ticks") : 0;
        if (args.has("ticks") && ticks < 1) throw new ActionException("ticks 要至少 1");
        if (state.equals("up") && args.has("ticks")) throw new ActionException("state=up 不带 ticks");
        int hold = state.equals("tap") ? Math.max(1, ticks) : ticks;
        Minecraft mc = Minecraft.getInstance();
        KeyMapping[] key = new KeyMapping[1];
        PlayerInput.Pressed pressed = Game.onClient(() -> {
            if (mc.player == null) throw new ActionException("还没进入世界");
            key[0] = PlayerInput.find(args.str("key"));
            if (state.equals("up")) {
                PlayerInput.release(key[0]);
                return new PlayerInput.Pressed(false, null);
            }
            // 开着界面时游戏不处理按键映射：按下去不生效，攒下的点击还会在关掉界面后冒出来，所以直接拒绝
            if (mc.screen != null) {
                throw new ActionException("开着界面 " + mc.screen.getClass().getSimpleName() + "，按键映射不生效：先关界面（ui op=key key=256 是按 ESC），界面里的操作用 ui、slot");
            }
            return PlayerInput.press(key[0], hold);
        });
        JsonObject o = new JsonObject();
        o.addProperty("key", key[0].getName());
        o.addProperty("state", state);
        if (pressed.canceled()) o.addProperty("canceled", "鼠标键的 InputEvent.MouseButton.Pre 被模组取消了，和真鼠标一样这次不算按下");
        if (pressed.released() != null) o.addProperty("held", PlayerInput.await(pressed.released(), hold));
        Game.onClient(() -> {
            o.addProperty("down", key[0].isDown());
            // 按完开了界面（inventory 开背包、对着工作台 use）就报出来，接着用 slot、ui
            if (mc.screen != null) o.addProperty("screenNow", mc.screen.getClass().getSimpleName());
            return null;
        });
        if (Freeze.frozen) o.addProperty("note", "世界冻结中：射出的箭、生物都不动。像玩家一样玩先 mcai unfreeze，或 game start 加 live=1");
        return o;
    }
}
