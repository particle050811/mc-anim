package mcai.action;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import mcai.Action;
import mcai.ActionException;
import mcai.Args;
import mcai.Game;
import mcai.PlayerInput;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.client.gui.screens.inventory.CreativeModeInventoryScreen;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ClickType;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.ItemStack;
import net.minecraftforge.items.SlotItemHandler;

import java.util.List;

/**
 * 点容器界面的格子（测试用）。ui op=click 也能点到格子，但要按界面坐标算位置，Shift 又读的是真实键盘（Screen.hasShiftDown），锁定时按不出来；
 * 这里直接走 MultiPlayerGameMode.handleInventoryMouseClick，和真人点一下发的是同一个包，本地预测、服务端核算都照原版。
 */
public class SlotAction implements Action {
    /** 点完等几刻再读格子：服务端算完（合成结果格、Shift 搬到哪）才把格子同步回来，集成服务端一来一回一两刻 */
    private static final int SETTLE_TICKS = 3;

    public String name() {
        return "slot";
    }

    public String doc() {
        return "点当前打开的容器界面（背包、工作台、箱子、模组的合成台）里的格子，和真人点一下走同一条路：button=left 拿起或放下整组、right 拿一半或放一个，"
                + "shift=1 整组移到另一边（从合成结果格取是能合多少合多少）；index=-999 点到界面外（扔掉手上拿着的）。不给 index 就只列格子。"
                + "返回有东西的格子、每段格子属于哪个容器（ranges）、手上拿着的（carried，空手时没有这一项）。关容器界面用 ui op=key key=256（ESC）";
    }

    public List<Param> params() {
        return List.of(
                Param.opt("index", "序号", "第几格（ranges 里看哪段是合成格、结果格、背包），-999 = 界面外；不给就只列"),
                Param.opt("button", "left|right", "默认 left"),
                Param.opt("shift", "0|1", "1 = 按住 Shift 点（快速移动）"));
    }

    public Where where() {
        return Where.HTTP;
    }

    public JsonElement run(Args args) throws Exception {
        Minecraft mc = Minecraft.getInstance();
        if (!args.has("index")) return Game.onClient(() -> describe(mc));
        int index = (int) args.num("index");
        String button = args.str("button", "left");
        if (!button.equals("left") && !button.equals("right")) throw new ActionException("button 只能是 left 或 right，收到 " + button);
        boolean shift = args.num("shift", 0) != 0;
        long start = Game.onClient(() -> {
            if (mc.player == null || mc.gameMode == null) throw new ActionException("还没进入世界");
            if (!(mc.screen instanceof AbstractContainerScreen<?>)) {
                throw new ActionException("没开容器界面（现在：" + (mc.screen == null ? "无" : mc.screen.getClass().getSimpleName())
                        + "）。背包 press key=inventory state=tap；工作台、箱子先 look 对准再 press key=use state=tap");
            }
            // 创造物品栏的格子是界面自己的，点击走 handleCreativeModeItemAdd，不是这条路
            if (mc.screen instanceof CreativeModeInventoryScreen) throw new ActionException("创造模式物品栏不支持，切生存模式，或用 cmd give");
            // 和 AbstractContainerScreen.slotClicked 一样用界面自己的 menu：背包界面的 menu 是 inventoryMenu，player.containerMenu 可能还是上一个没关干净的容器
            AbstractContainerMenu menu = ((AbstractContainerScreen<?>) mc.screen).getMenu();
            if (index != AbstractContainerMenu.SLOT_CLICKED_OUTSIDE && (index < 0 || index >= menu.slots.size())) {
                throw new ActionException("index 超出范围：这个界面有 " + menu.slots.size() + " 格（0～" + (menu.slots.size() - 1) + "），-999 是界面外");
            }
            mc.gameMode.handleInventoryMouseClick(menu.containerId, index, button.equals("right") ? 1 : 0,
                    shift ? ClickType.QUICK_MOVE : ClickType.PICKUP, mc.player);
            return PlayerInput.ticks();
        });
        PlayerInput.awaitTick(start + SETTLE_TICKS);
        return Game.onClient(() -> {
            JsonObject o = describe(mc);
            o.addProperty("clicked", index);
            o.addProperty("button", button);
            o.addProperty("shift", shift);
            return o;
        });
    }

    /** 当前容器的格子：有东西的逐个列，连续属于同一个容器的合成一段（ranges），点哪格按它找。没开容器界面就列玩家背包 */
    static JsonObject describe(Minecraft mc) {
        if (mc.player == null) throw new ActionException("还没进入世界");
        AbstractContainerMenu menu = mc.screen instanceof AbstractContainerScreen<?> cs ? cs.getMenu() : mc.player.inventoryMenu;
        JsonObject o = new JsonObject();
        o.addProperty("menu", name(menu.getClass()));
        if (mc.screen != null) o.addProperty("screen", mc.screen.getClass().getSimpleName());
        o.addProperty("size", menu.slots.size());
        // 接口的 Gson 不输出 null，空手就不写这一项
        if (!menu.getCarried().isEmpty()) o.add("carried", stack(menu.getCarried()));
        JsonArray ranges = new JsonArray(), slots = new JsonArray();
        Object lastOwner = null;
        JsonObject range = null;
        for (int i = 0; i < menu.slots.size(); i++) {
            Slot s = menu.slots.get(i);
            // Forge 的物品栏能力格（模组的机器、合成台常用）共用一个空的 container，按它背后的 IItemHandler 分段
            Object owner = s instanceof SlotItemHandler h ? h.getItemHandler() : s.container;
            String inv = name(owner.getClass());
            if (owner != lastOwner) {
                range = new JsonObject();
                range.addProperty("inv", inv);
                range.addProperty("from", i);
                ranges.add(range);
                lastOwner = owner;
            }
            range.addProperty("to", i);
            if (!s.hasItem()) continue;
            JsonObject e = stack(s.getItem());
            e.addProperty("index", i);
            e.addProperty("inv", inv);
            e.addProperty("invSlot", s.getContainerSlot());
            slots.add(e);
        }
        o.add("ranges", ranges);
        o.add("slots", slots);
        return o;
    }

    private static JsonObject stack(ItemStack st) {
        JsonObject o = new JsonObject();
        o.addProperty("item", BuiltInRegistries.ITEM.getKey(st.getItem()).toString());
        o.addProperty("count", st.getCount());
        return o;
    }

    /** 匿名类的 getSimpleName 是空串，退回全名 */
    private static String name(Class<?> c) {
        return c.getSimpleName().isEmpty() ? c.getName() : c.getSimpleName();
    }
}
