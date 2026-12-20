package mcai.action;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import mcai.Action;
import mcai.ActionException;
import mcai.Args;
import mcai.Game;
import mcai.PlayerInput;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.EntityHitResult;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.Vec3;

import java.util.List;
import java.util.concurrent.CompletableFuture;

/** 像玩家动鼠标一样转视角（测试用通道，见 PlayerInput）。和 cam 的区别：不切旁观、不传送，生存模式的玩家照样能走能打。 */
public class LookAction implements Action {
    public String name() {
        return "look";
    }

    public String doc() {
        return "转玩家视角（不切旁观、不传送，和动鼠标一样）：yaw/pitch 给朝向，或 at 给看向的点；给了 ticks 就在这么多个客户端刻里匀速转过去（模拟扫视），"
                + "转完才返回，水平走最短的方向。返回转完的朝向和准星对着什么（hit）";
    }

    public List<Param> params() {
        return List.of(
                Param.opt("yaw", "度", "水平朝向：0 朝南(+Z)，90 朝西(-X)，180 朝北，-90 朝东；不给就保持"),
                Param.opt("pitch", "度", "俯仰：正值朝下，90 看脚下，-90 仰视；不给就保持"),
                Param.opt("at", "x,y,z", "看向这个点（从玩家眼睛算），和 yaw/pitch 二选一"),
                Param.opt("ticks", "刻数", "用多少个客户端刻（每秒 20 刻）转过去，不给就当场转到"));
    }

    public Where where() {
        return Where.HTTP;
    }

    public JsonElement run(Args args) throws Exception {
        if (args.has("at") && (args.has("yaw") || args.has("pitch"))) throw new ActionException("at 和 yaw/pitch 只能给一种");
        if (!args.has("at") && !args.has("yaw") && !args.has("pitch")) throw new ActionException("要给 yaw、pitch 或 at");
        int ticks = args.has("ticks") ? (int) args.num("ticks") : 0;
        if (args.has("ticks") && ticks < 1) throw new ActionException("ticks 要至少 1");
        Minecraft mc = Minecraft.getInstance();
        long[] start = new long[1];
        CompletableFuture<Void> done = Game.onClient(() -> {
            LocalPlayer p = mc.player;
            if (p == null) throw new ActionException("还没进入世界");
            float yaw = (float) args.num("yaw", p.getYRot());
            float pitch = (float) args.num("pitch", p.getXRot());
            if (args.has("at")) {
                Vec3 d = args.vec("at").subtract(p.getEyePosition());
                double flat = Math.sqrt(d.x * d.x + d.z * d.z);
                // 同 cam 的 look：正上、正下看时水平分量为 0，yaw 保持原值
                if (flat > 1e-6) yaw = (float) Math.toDegrees(Math.atan2(-d.x, d.z));
                pitch = (float) -Math.toDegrees(Math.atan2(d.y, flat));
            }
            start[0] = PlayerInput.ticks();
            return PlayerInput.turn(yaw, pitch, ticks);
        });
        PlayerInput.await(done, ticks);
        // 当场转到的也等一刻：游戏下一刻才按新朝向选中方块（hit）、把朝向发给服务端
        if (ticks == 0) PlayerInput.awaitTick(start[0] + 1);
        return Game.onClient(() -> {
            LocalPlayer p = mc.player;
            if (p == null) throw new ActionException("玩家没了（退出世界、换维度或重生）");
            JsonObject o = new JsonObject();
            o.addProperty("yaw", StateAction.round(Mth.wrapDegrees(p.getYRot())));
            o.addProperty("pitch", StateAction.round(p.getXRot()));
            o.add("pos", StateAction.vec(p.getEyePosition()));
            o.add("hit", hit(mc));
            return o;
        });
    }

    /** 准星对着什么：游戏每刻开头 pick 出的 hitResult（和真人看到的方块描边、能打到的实体是同一个） */
    static JsonObject hit(Minecraft mc) {
        JsonObject o = new JsonObject();
        HitResult h = mc.hitResult;
        if (h instanceof BlockHitResult b && h.getType() == HitResult.Type.BLOCK && mc.level != null) {
            o.addProperty("type", "block");
            o.add("pos", StateAction.vec(Vec3.atLowerCornerOf(b.getBlockPos())));
            o.addProperty("block", BuiltInRegistries.BLOCK.getKey(mc.level.getBlockState(b.getBlockPos()).getBlock()).toString());
            o.addProperty("face", b.getDirection().getName());
        } else if (h instanceof EntityHitResult eh && h.getType() == HitResult.Type.ENTITY) {
            Entity e = eh.getEntity();
            o.addProperty("type", "entity");
            o.addProperty("entity", BuiltInRegistries.ENTITY_TYPE.getKey(e.getType()).toString());
            o.addProperty("name", e.getName().getString());
            o.addProperty("id", e.getId());
        } else {
            o.addProperty("type", "miss");
        }
        return o;
    }
}
