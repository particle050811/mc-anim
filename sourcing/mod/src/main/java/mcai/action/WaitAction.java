package mcai.action;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import mcai.Action;
import mcai.ActionException;
import mcai.Args;
import mcai.PlayerInput;

import java.util.List;

/** 按客户端刻等（测试用）：命令行两次调用之间隔着起 Python 的时间，刻数不准；要准就把 press、look、wait 写进同一个 batch。 */
public class WaitAction implements Action {
    public String name() {
        return "wait";
    }

    public String doc() {
        return "等 ticks 个客户端刻（每秒 20 刻）再返回，给按键、转向之间留出游戏反应的时间；不排队。要刻数准就和 press、look 写进同一个 batch";
    }

    public List<Param> params() {
        return List.of(Param.must("ticks", "刻数", "等多少个客户端刻"));
    }

    public Where where() {
        return Where.HTTP;
    }

    public boolean exclusive() {
        // 只是等，不碰游戏状态：不占着队，别人的动作照常做
        return false;
    }

    public JsonElement run(Args args) throws Exception {
        int ticks = (int) args.num("ticks");
        if (ticks < 1) throw new ActionException("ticks 要至少 1");
        long start = PlayerInput.ticks();
        PlayerInput.awaitTick(start + ticks);
        JsonObject o = new JsonObject();
        o.addProperty("waited", PlayerInput.ticks() - start);
        return o;
    }
}
