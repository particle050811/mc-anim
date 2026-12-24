#!/usr/bin/env python3
"""体素世界（engine/voxel/）的方块表和群系色：每种方块状态的面（贴图、染色、朝向）全从 jar 里查，不自己编（用户 10-03：用 MC 真实材质）。
blockstates → models → 每个面的贴图和 tintindex，解析照 资源包.py。读哪些 jar 由配方点名（sourcing/extract.toml 的步骤里 --jar {jar:<id>}，
id 在 sourcing/jars.toml 登记；用户 11-09 定方块表兼容任意模组），第一个要是原版客户端，资源按给的顺序查、先找到的算。

两种跑法：
  增量（--基 <旧方块表.json> <旧方块表.png>，全局表和按作品的附加表都走这个）：旧表的贴图号、面组号、方块顺序和图集里的像素原样留着，只在后面追加。
    追加哪些：--结构（结构模板 .nbt 的调色板，只收用到的）、--状态表（一行一个方块状态，# 开头是注释）、--存档 里出现、旧表里查不到的状态；
    旧表里没有的方块 id 先补它的默认状态（规则同全量），再补出现过的。给的 jar 里查不到 blockstates 的、方块实体画的（没有元素）打出来，不算错。
    什么都没追加时原样拷旧表（配方的输入是当前的表，重跑得到同一份）。不出群系色。
    --重判类别：旧表里照现在的规则该是半透明的状态也改过来（只改类，号、图集不动；全局表和附加表要一起换，附加表才还是全局表的超集）。
    --重导 <方块 id 通配>：旧表里对上的状态照现在的规则重导，原位换键、换面组（体素号不变），这个方块其余的状态补在表尾（见 redo_blocks）。
    --变体：旧表里的状态补随机模型的候选（变体），用了 uvlock 的状态照现在的规则原位重导（见 fill_variants）。
    --贴墙抬起 <像素>：这次新算的面里，整片贴着墙、离墙不到这么远的抬到这么远（见 lift_flat）。
  全量（不给 --基）：jar 里每个 blockstates 都导，从头排号。重排后贴图号、方块号全变，现用的表不走这条，只有群系色.json 还由它出。
    variants 不超过 4 个的全导，多的只导第一个；multipart 按 when 里的属性取全部组合（补 none 见 CONNECT_VALUES），
    模组（第 3 个 jar 起）组合数超过 --多部件上限（默认 256）的只导不带属性的；再补存档、结构、状态表里出现过的；双格高的下半格导了上半格也导。
最后核对来源里每个状态都查得到（查法同 engine/voxel/真实方块表.ts 的 voxelFromState），查不到的打出来（告示牌、头颅这类方块实体画的不画；箱子一族照游戏录的面画，见 BER_FACES）。
染色分几路（见 tint_route）：grass / foliage / water 按群系取色，canopy / mangrove 是暮色的树叶算法，"#rrggbb" 是定值；按位置变色的方块取近似。
新模组有染色的方块要在 TINT 里逐个补（照它的 BlockColors 注册）。

输出在 --出（默认 src/模型/场景/关键帧/）：
  方块表.png：每张贴图 16×16 竖排；方块表.json：贴图 [id]（序号 < 4096，engine/voxel/网格.ts 把贴图号和染色、随机转并进 16 位数）、面组 [[面...]]（一个部件按一种旋转摆好的全部面，状态间共用）、
    方块 {状态: [标志, 染, 面组号...]}，标志 = 类(0 solid/1 cutout/2 translucent/3 liquid) + 4 满(整格不透明) + 8 遮(整格碰撞箱) + 16 光(环境光遮蔽) + 32 转(4 个差 y 旋转的变体，贴图随机转) + 64 偏(花草 ±0.25 格随机偏)；
    每个面 [朝向, 剔除方向, 贴图, 叠加贴图(-1 无), 染, 明暗, 四角 xyz, 四角 uv]：朝向 +x -x +y -y +z -z（场景坐标，北 = +y、上 = +z）或空串，坐标和 uv 以 1/16 格为单位。
    明暗 = shade（0/1）+ 2 × 满亮（面的 forge_data block_light 15，游戏里不受光照；有叠加层的面是叠加层满亮、底层照常）+ 4 × 条件（暮色力场的元素：1 + 2 × 方向号 + (if 为真 ? 1 : 0)，
    方向号是 FF_EXTRA 里的下标；0 = 无条件），engine/voxel/网格.ts 照它当场取舍（见 FF_EXTRA 前的说明）。
    变体 {状态: [模式, [权重, 面组号...], ...]}：随机模型的全部候选（第一项就是 方块 里那条），模式和挑法见 random_variants、engine/voxel/方块随机.ts。
    blockstates 写了 uvlock 的照原版重算 uv（uvlock_uv）。
  群系色.json（只全量）：{群系: {草, 叶, 水, 草修饰?, 叶修饰?}}（#rrggbb），规则见 biome_colors()。
  --来源 <json>：写 {输出文件: [新追加的内容取自哪些 jar]}（anim extract 的 {产物来源}，--register 照它记来源）。
  --自制包 <包.jar> <取自.json>：--jar 里有自己打的资源包时，来源记包里东西取自的那几个 jar（例子是「方块附加-酒狐不放水」）。

用法：anim extract 关键帧方块（全局表，增量）、anim extract 关键帧方块-全量；按作品的附加表见 .agents/memory/取材/方块表.md「给方块表加模组方块」。
  关键帧方块.py --列状态 <结构.nbt>…：只把结构里用到的方块状态按字典序打出来（做 --状态表 用），不读 jar。
"""
import argparse, gzip, io, itertools, json, math, os, re, shutil, struct, sys, zipfile
from collections import defaultdict
from pathlib import Path
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 资源包 import ResourcePack, rid, when_ok, when_value, turn, rot, VEC, UAX, VAX, white
import 读区块 as RD

ROOT = Path.cwd()
JARS = []    # main() 按 --jar 填：资源按这个顺序查，先找到的算（模组没有覆盖原版的资源）
SAVES = []   # main() 按 --存档 填（只读）；相对路径相对游戏环境目录 ANIM_GAME

# 半透明层：原版写在代码里（ItemBlockRenderTypes 的静态初始化，照 1.20.1 客户端 jar 反汇编、官方映射对名），水、熔岩是液体另算；
# 模组方块看 Forge 模型的 render_type（模型和 parent 链上先写的算）。代码里 setRenderLayer 的模组方块读不到，照旧按贴图透明度分镂空、实心
_COLORS = ("white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray", "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black")
TRANSLUCENT = {"minecraft:water", "minecraft:lava", "minecraft:ice", "minecraft:nether_portal", "minecraft:slime_block", "minecraft:honey_block",
               "minecraft:frosted_ice", "minecraft:bubble_column", "minecraft:tinted_glass"} | {f"minecraft:{c}_stained_glass{p}" for c in _COLORS for p in ("", "_pane")}
# 液体（方块模型里没有元素，游戏用 LiquidBlockRenderer 画）：气泡柱画成水；匠魂史莱姆液用它的流体贴图
LIQUID = {"minecraft:water": "minecraft:block/water_still", "minecraft:bubble_column": "minecraft:block/water_still", "minecraft:lava": "minecraft:block/lava_still",
          # 血肉重铸的酸液：TintedFluidType 用原版水的贴图乘上定色（ModFluids 注册 acid 时写的 0xFF39FF14）
          "biomancy:acid_fluid_block": "minecraft:block/water_still"}
SLIME_FLUID_RE = re.compile(r"tconstruct:(earth|sky|ender)_slime_fluid$")
# OffsetType.XZ 的花草（BlockBehaviour.Properties.offsetType）
OFFSET_WORDS = ("grass", "fern", "tulip", "orchid", "allium", "bluet", "daisy", "poppy", "dandelion", "cornflower", "lily_of_the_valley", "mayapple", "fiddlehead")
DIRS = {(1, 0, 0): "+x", (-1, 0, 0): "-x", (0, 1, 0): "+y", (0, -1, 0): "-y", (0, 0, 1): "+z", (0, 0, -1): "-z"}
# 暮色力场（twilightforest:force_field 加载器，暮色 4.3.2508 的 ForceFieldModel / ForceFieldBlock，反编译核过）：方块状态带 6 个方向的连接属性，
# 模型的 48 个元素各带 condition（方向、if、parents）。6 条板、6 个端帽只看状态，导出时就按状态取舍；12 块斜角板要不要（cornerConnects）、
# 相邻力场之间的面剔不剔（skipRender 里 directions 那张表）都要看邻居，导出时编进面的明暗字段（见文件头），engine/voxel/网格.ts 当场算。
# 方向号照暮色 ForceFieldModel.ExtraDirection 的顺序
FORCE_FIELD_LOADER = "twilightforest:force_field"
FF_PRIMARY = ("down", "up", "north", "south", "west", "east")
FF_EXTRA = FF_PRIMARY + ("down_north", "down_south", "down_west", "down_east", "up_north", "up_south", "up_west", "up_east", "north_west", "north_east", "south_west", "south_east")
# 暮色城堡门（twilightforest:castle_door 加载器，暮色 4.3.2508 的 UnbakedCastleDoorModel / CastleDoorModel / ConnectionLogic，反编译核过）：每个面分四个象限，
# 底色每象限一张；符文层每象限按邻居挑五种连法之一（NONE 用 overlay 贴图，其余用 overlay_connected 的四分之一），满亮、按门的颜色染。
# 连法要看邻居，导出时五种都导，编进面的明暗字段：条件 = 64 + (轴 × 4 + 象限) × 5 + 连法（轴 0 x、1 y、2 z，照 AXIS_PLANE_DIRECTIONS），engine/voxel/网格.ts 当场挑
DOOR_LOADER = "twilightforest:castle_door"
DOOR_PLANE = {"x": ("up", "north", "down", "south"), "y": ("north", "east", "south", "west"), "z": ("up", "east", "down", "west")}
DOOR_LOGIC = ((0, 0, 16, 16), (0, 0, 8, 8), (0, 8, 8, 16), (8, 0, 16, 8), (8, 8, 16, 16))   # NONE CORNERLESS VERTICAL HORIZONTAL CORNER 的 u0 v0 u1 v1
# 暮色巨型方块（twilightforest:giant_block，GiantBlockModel）：4×4×4 一组，每面只取贴图里 4×4 像素的一块，取哪块看方块坐标（calculateOffset，先加 magicOffsetFromDir）；
# 同一组里挨着的面不画。只和坐标除以 4 的余数有关，导成 64 个候选（随机模型的模式 2，下标 = (x % 4 × 4 + y % 4) × 4 + z % 4）
GIANT_LOADER = "twilightforest:giant_block"
GIANT_MAGIC = {"down": (0, 0, 2), "north": (0, 1, 0), "south": (0, 1, 0), "west": (0, 1, -1), "east": (0, 1, -1), "up": (0, 0, -1)}
FACE_ORDINAL = {"down": 0, "up": 1, "north": 2, "south": 3, "west": 4, "east": 5}
# 方块实体渲染器（BER）画的方块：blockstates 里只有粒子贴图、没有元素。面照游戏录的（录方块实体面.py → 方块实体面.json），不按 ModelPart 自己推；
# 贴图是实体贴图，每张面用到的那块抠成一张 16×16（texture_crop）。现在有箱子一族（ChestRenderer：原版、陷阱箱、暮色八种木箱、夸克各木种，几何一样只换贴图），
# 和逐个状态录的告示牌、旗帜、头颅、床、暮色的蝉（只录了一种木头、一种颜色、骷髅头，见 录方块实体面.py 的 placements）
BER_FACES = Path(__file__).with_name("方块实体面.json")
HFACING = ("north", "east", "south", "west")   # 录的面绕 y 轴转一次 (x, z) → (16 − z, x)，facing 照这个顺序往后挪一个
TF_CHEST_DIRS = {"twilight_oak": "twilight", "canopy": "canopy", "mangrove": "mangrove", "dark": "darkwood", "time": "time", "transformation": "trans", "mining": "mining", "sorting": "sort"}


# 逐个状态录的（方块实体面.json 的 状态）：表里的键只带画法有关的属性，不带 waterlogged、occupied（床有没有人睡），网格照属性对得上（真实方块表.ts 的 voxelFromState）
BER_IGNORED_PROPS = ("waterlogged", "occupied")


def ber_key_props(props):
    return {k: v for k, v in props.items() if k not in BER_IGNORED_PROPS}


# 逐个状态的只录了一种（橡木告示牌、红床、骷髅头）：别的木头、颜色、头颅几何一样，只换实体贴图。僵尸头多一层帽子、猪灵头、龙头模型不一样，不套
SIGN_WOODS = ("oak", "spruce", "birch", "jungle", "acacia", "dark_oak", "mangrove", "cherry", "bamboo", "crimson", "warped")
BED_COLORS = ("white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray", "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black")
SKULL_TEXTURES = {"skeleton": "minecraft:entity/skeleton/skeleton", "wither_skeleton": "minecraft:entity/skeleton/wither_skeleton", "creeper": "minecraft:entity/creeper/creeper"}
# 旗帜：游戏先画 banner_base，旗面再盖一层乘了底色的 banner/base（BannerRenderer.renderPatterns，底色是方块 id 里的颜色，图案在方块实体数据里、不画）。
# 两张图旗面那块（u < 42、v < 41；杆、横梁在外面）像素一样，所以录的白旗帜的旗面标成染色、染成底色就和游戏一样。颜色是 DyeColor 的 textureDiffuseColor（1.20.1 反编译核过）
BANNER_DYES = {"white": "#f9fffe", "orange": "#f9801d", "magenta": "#c74ebd", "light_blue": "#3ab3da", "yellow": "#fed83d", "lime": "#80c71f", "pink": "#f38baa", "gray": "#474f52",
               "light_gray": "#9d9d97", "cyan": "#169c9c", "purple": "#8932b8", "blue": "#3c44aa", "brown": "#835432", "green": "#5e7c16", "red": "#b02e26", "black": "#1d1d21"}
BANNER_FLAG = ("minecraft:entity/banner_base", 42, 41)


def ber_template(name):
    """方块 id → (录了的那个方块 id, {录的贴图: 换成的贴图})；本身就录了的、套不上的返回 (name, {})"""
    ns, n = name.split(":")
    if ns != "minecraft": return name, {}
    m = re.fullmatch(r"(\w+?)_(wall_)?sign", n)
    if m and m.group(1) in SIGN_WOODS: return f"minecraft:oak_{m.group(2) or ''}sign", {"minecraft:entity/signs/oak": f"minecraft:entity/signs/{m.group(1)}"}
    m = re.fullmatch(r"(\w+)_bed", n)
    if m and m.group(1) in BED_COLORS: return "minecraft:red_bed", {"minecraft:entity/bed/red": f"minecraft:entity/bed/{m.group(1)}"}
    m = re.fullmatch(r"(\w+?)_(wall_)?(skull|head)", n)
    if m and m.group(1) in SKULL_TEXTURES: return f"minecraft:skeleton_{m.group(2) or ''}skull", {SKULL_TEXTURES["skeleton"]: SKULL_TEXTURES[m.group(1)]}
    m = re.fullmatch(r"(\w+?)_(wall_)?banner", n)
    if m and m.group(1) in BANNER_DYES: return f"minecraft:white_{m.group(2) or ''}banner", {}
    return name, {}


def ber_tint(name):
    """BER 方块的定值染色和哪些面染：(颜色, 面是否染(贴图, 面)) ；不染返回 None。现在只有旗帜的旗面（见 BANNER_DYES）"""
    ns, n = name.split(":")
    m = re.fullmatch(r"(\w+?)_(wall_)?banner", n) if ns == "minecraft" else None
    if not (m and m.group(1) in BANNER_DYES): return None
    tex, u1, v1 = BANNER_FLAG
    return BANNER_DYES[m.group(1)], lambda t, quad: t == tex and max(v[3] for v in quad) <= u1 + 1e-6 and max(v[4] for v in quad) <= v1 + 1e-6


def ber_state_of(states, name, props):
    """来源里的一个状态对上录的哪一个（画法有关的属性都一样；没录这个方块的照 ber_template 套录了的、换贴图）：[(贴图, 贴图尺寸, 面)…]，没有返回 None"""
    want = ber_key_props(props)
    base, swap = ber_template(name)
    for st, rec in states.items():
        n, p = parse(st)
        if n == base and ber_key_props(p) == want: return [[swap.get(t, t), size, q] for t, size, q in rec]   # 换上的贴图原版和录的那张一样大，texture_crop 照样核
    return None


def ber_recorded_ids(states):
    return {parse(st)[0] for st in states}


def chest_textures(name):
    """箱子一族：方块 id → {single, left, right: 实体贴图 id}（各模组 ChestRenderer 子类的贴图路径；只有 single 的不分左右半，连成一对也各画单个）；
    不是箱子返回 None。夸克的 lootr_ 系不算（装了 Lootr 才有）"""
    ns, n = name.split(":")
    if ns == "minecraft" and n in ("chest", "trapped_chest"):
        b = "normal" if n == "chest" else "trapped"
        return {"single": f"minecraft:entity/chest/{b}", "left": f"minecraft:entity/chest/{b}_left", "right": f"minecraft:entity/chest/{b}_right"}
    if ns == "twilightforest" and n.endswith("_chest") and n[:-6] in TF_CHEST_DIRS:
        d = TF_CHEST_DIRS[n[:-6]]
        return {"single": f"twilightforest:model/chest/{d}/{d}", "left": f"twilightforest:model/chest/{d}/left", "right": f"twilightforest:model/chest/{d}/right"}
    m = re.fullmatch(r"(\w+?)_(trapped_)?chest", n)
    if ns == "quark" and m and not n.startswith("lootr_"):
        d, single = f"quark:quark_variant_chests/{m.group(1)}", "trap" if m.group(2) else "normal"
        pre = "trap_" if m.group(2) else ""
        return {"single": f"{d}/{single}", "left": f"{d}/{pre}left", "right": f"{d}/{pre}right"}
    # 冰火的幽灵箱子：RenderGhostChest 就是原版 ChestRenderer，贴图换成 IafClientSetup.GHOST_CHEST_*_LOCATION（反编译核过）
    if name == "iceandfire:ghost_chest":
        d = "iceandfire:models/ghost/ghost_chest"
        return {"single": d, "left": f"{d}_left", "right": f"{d}_right"}
    # Goety 的高脚箱：LoftyChestRenderer 自己建模，箱体、盖子、锁扣和原版单个箱子逐项一样，朝向转法也一样；不认 ChestType，总画单个（反编译核过）
    if name == "goety:lofty_chest": return {"single": "goety:entity/chest/lofty_chest"}
    return None

f32 = lambda v: struct.unpack("f", struct.pack("f", v))[0]   # Java 的 float


# ---------- uvlock ----------
# blockstates 的 uvlock：照原版 1.20.1 FaceBakery.recomputeUVs 和 BlockMath.getUVLockTransform（反编译核过）重算面的 uv 和贴图转角，
# 方块转了贴图不跟着转（楼梯、墙、栅栏转向后木纹、砖缝还是朝世界的方向）。矩阵都是 4×4，按列向量乘
def _rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return [[1, 0, 0, 0], [0, c, -s, 0], [0, s, c, 0], [0, 0, 0, 1]]


def _rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, 0, s, 0], [0, 1, 0, 0], [-s, 0, c, 0], [0, 0, 0, 1]]


def _mul(a, b): return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def _inv_rot(a):
    """纯旋转的逆（转置左上 3×3）"""
    return [[a[j][i] for j in range(3)] + [0] for i in range(3)] + [[0, 0, 0, 1]]


def _apply(m, v): return [sum(m[i][k] * v[k] for k in range(4)) for i in range(4)]


_FACE_DIRS = ("down", "up", "north", "south", "west", "east")
# BlockMath.VANILLA_UV_TRANSFORM_LOCAL_TO_GLOBAL
_UV_L2G = {"south": _rot_y(0), "east": _rot_y(math.pi / 2), "west": _rot_y(-math.pi / 2), "north": _rot_y(math.pi), "up": _rot_x(-math.pi / 2), "down": _rot_x(math.pi / 2)}
_UV_G2L = {d: _inv_rot(m) for d, m in _UV_L2G.items()}


def _nearest_dir(v):
    """Direction.getNearest：点积最大的方向（同分取先列的）"""
    best, out = -1e9, None
    for d in _FACE_DIRS:
        dot = sum(v[i] * VEC[d][i] for i in range(3))
        if dot > best: best, out = dot, d
    return out


def uvlock_uv(uv4, rotation, face_dir, rx, ry):
    """原版 recomputeUVs：(u1, v1, u2, v2)（1/16 格）、贴图转角、面的方向（模型里的）、blockstates 的转角（几个 90°）→ 新的 (u1, v1, u2, v2) 和转角"""
    r = _mul(_rot_y(-ry * math.pi / 2), _rot_x(-rx * math.pi / 2))   # BlockModelRotation：rotateYXZ(-y, -x, 0)
    to_dir = _nearest_dir(_apply(r, list(VEC[face_dir]) + [0])[:3])
    t = _mul(_mul(_UV_G2L[face_dir], _inv_rot(r)), _UV_L2G[to_dir])
    m = _mul(_mul([[1, 0, 0, .5], [0, 1, 0, .5], [0, 0, 1, .5], [0, 0, 0, 1]], t), [[1, 0, 0, -.5], [0, 1, 0, -.5], [0, 0, 1, -.5], [0, 0, 0, 1]])
    u1, v1, u2, v2 = uv4
    a, b = _apply(m, [u1 / 16, v1 / 16, 0, 1]), _apply(m, [u2 / 16, v2 / 16, 0, 1])
    f2, f3, f6, f7 = 16 * a[0], 16 * a[1], 16 * b[0], 16 * b[1]
    sign = lambda x: (x > 1e-6) - (x < -1e-6)
    nu1, nu2 = (f2, f6) if sign(u2 - u1) == sign(f6 - f2) else (f6, f2)
    nv1, nv2 = (f3, f7) if sign(v2 - v1) == sign(f7 - f3) else (f7, f3)
    ang = math.radians(rotation)
    w = _apply(m, [math.cos(ang), math.sin(ang), 0, 0])
    rot_out = (-round(math.degrees(math.atan2(w[1], w[0])) / 90) * 90) % 360
    return [nu1, nv1, nu2, nv2], rot_out


def uvs_by_face(d, F, T):
    """原版 BlockElement.uvsByFace：模型面没写 uv 时按元素边界取"""
    return {"down": [F[0], 16 - T[2], T[0], 16 - F[2]], "up": [F[0], F[2], T[0], T[2]], "north": [16 - T[0], 16 - T[1], 16 - F[0], 16 - F[1]],
            "south": [F[0], 16 - T[1], T[0], 16 - F[1]], "west": [F[2], 16 - T[1], T[2], 16 - F[1]], "east": [16 - T[2], 16 - T[1], 16 - F[2], 16 - F[1]]}[d]


def hexc(v): return "#%06x" % (v & 0xFFFFFF)


def q(v):
    """面的坐标、uv（以 1/16 格为单位）：整数写成整数，其余留三位小数，JSON 短一半"""
    v = round(v, 3)
    return int(v) if v == int(v) else v


def colormap_color(png, t, d):
    """原版 GrassColor.get / FoliageColor.get(double 温度, double 湿度)：湿度乘温度，查 256×256 的色图（超出返回 0xFF00FF）"""
    d = d * t
    i, j = int((1.0 - t) * 255.0), int((1.0 - d) * 255.0)
    if (j << 8 | i) >= 65536: return 0xFF00FF
    r, g, b = png.getpixel((i, j))[:3]
    return r << 16 | g << 8 | b


# ---------- 染色 ----------
# 原版 BlockColors.createDefault
TINT = {
    **{f"minecraft:{n}": "grass" for n in ("grass_block", "grass", "tall_grass", "fern", "large_fern", "potted_fern", "sugar_cane", "pink_petals")},
    **{f"minecraft:{n}": "foliage" for n in ("oak_leaves", "jungle_leaves", "acacia_leaves", "dark_oak_leaves", "mangrove_leaves", "vine")},
    **{f"minecraft:{n}": "water" for n in ("water", "bubble_column", "water_cauldron")},
    "minecraft:spruce_leaves": "#619961", "minecraft:birch_leaves": "#80a755", "minecraft:lily_pad": "#208030",
    "minecraft:attached_melon_stem": "#e0c71c", "minecraft:attached_pumpkin_stem": "#e0c71c",
    "biomancy:acid_fluid_block": "#39ff14",
    # 红石线按电量变色，取没电的颜色
    "minecraft:redstone_wire": "#4c0000",
    # 暮色森林 ColorHandler.registerBlockColors：
    "twilightforest:fiddlehead": "grass", "twilightforest:potted_fiddlehead": "grass",
    **{f"twilightforest:{n}": "foliage" for n in ("twilight_oak_leaves", "dark_leaves", "hardened_dark_leaves", "giant_leaves", "fallen_leaves")},
    "twilightforest:canopy_leaves": "canopy", "twilightforest:mangrove_leaves": "mangrove",
    "twilightforest:thorn_leaves": "#619961", "twilightforest:beanstalk_leaves": "#619961",   # FoliageColor.getEvergreenColor()
    "twilightforest:huge_lily_pad": "#208030",
    "twilightforest:pink_castle_rune_brick": "#ff00ff", "twilightforest:pink_castle_door": "#ff00ff",
    "twilightforest:blue_castle_rune_brick": "#00ffff", "twilightforest:blue_castle_door": "#00ffff",
    "twilightforest:yellow_castle_rune_brick": "#ffff00", "twilightforest:yellow_castle_door": "#ffff00",
    "twilightforest:violet_castle_rune_brick": "#4b0082", "twilightforest:violet_castle_door": "#4b0082",
    "twilightforest:violet_force_field": "#5c1074", "twilightforest:pink_force_field": "#fa057e", "twilightforest:orange_force_field": "#ff5b02",
    "twilightforest:green_force_field": "#89e701", "twilightforest:blue_force_field": "#0ddeff",
    # 按位置变色的（彩虹橡树叶、时间/变化/采矿/分类树叶）按群系树叶色；极光砖、塔木（波纹噪声取 HSV）不染。只长在地标和魔法树上，体素里几乎见不到
    **{f"twilightforest:{n}": "foliage" for n in ("rainbow_oak_leaves", "time_leaves", "transformation_leaves", "mining_leaves", "sorting_leaves")},
    "twilightforest:smoker": "grass", "twilightforest:fire_jet": "grass",   # 照原版草的颜色
    **{f"twilightforest:{n}": None for n in ("aurora_block", "aurora_pillar", "aurora_slab", "auroralized_glass",
                                             "towerwood", "cracked_towerwood", "infested_towerwood", "mossy_towerwood")},
    # 夸克：迈雅岩按位置取彩虹色（末地才有），不染
    **{f"quark:{n}": "grass" for n in ("potted_grass", "potted_large_fern", "potted_tall_grass", "potted_sugar_cane")},
    "quark:potted_vine": "foliage", "quark:cut_vine": "foliage",
}
# 匠魂的史莱姆草、叶、蕨、藤：SlimeColorizer 按坐标查 512 格一循环的色图，取整个循环的平均色（见 `slime_colors()`）
SLIME_RE = re.compile(r"tconstruct:(?:potted_)?(earth|sky|ichor|ender|blood)_(?:\w+_slime_grass|slime_leaves|slime_fern|slime_tall_grass|slime_vine)$")
QUARK_LEAVES_RE = re.compile(r"quark:(\w+?)_(hedge|leaf_carpet)$")


def tint_route(name, props, colors):
    if name in ("minecraft:melon_stem", "minecraft:pumpkin_stem"):   # 按生长阶段
        j = int(props.get("age", 0))
        return hexc(j * 32 << 16 | (255 - j * 8) << 8 | j * 4)
    if name in TINT: return TINT[name]
    m = SLIME_RE.match(name)
    if m: return colors["史莱姆"][m.group(1)]
    m = QUARK_LEAVES_RE.match(name)   # 夸克的树篱、落叶毯：AlikeColorHandler，照同种树叶的颜色（樱花、杜鹃、夸克自己的树叶不染）
    if m: return TINT.get(f"minecraft:{m.group(1)}_leaves")
    if name.startswith("twilightforest:hollow_") and name.endswith("_horizontal"): return colors["默认草"]   # 空心原木的苔藓：GrassColor.getDefaultColor()
    if name.startswith("twilightforest:hollow_") and name.endswith("_climbable"): return "foliage"   # 爬藤的那种按群系树叶色
    return None   # 模型里有 tintindex、但没登记 BlockColor 的（樱花树叶、炼药锅里的岩浆……），游戏里不染


def parse(state):
    if "[" not in state: return state, {}
    n, p = state[:-1].split("[")
    return n, dict(kv.split("=") for kv in p.split(",")) if p else {}


def state_name(name, props): return f"{name}[{','.join(f'{k}={v}' for k, v in sorted(props.items()))}]" if props else name


class TrackedPack(ResourcePack):
    """记下读过的文件各取自哪个 jar（增量时只有新追加的状态会读 jar，--来源 照它写）"""
    def __init__(self, jar_paths):
        super().__init__(jar_paths)
        self.paths, self.used = list(jar_paths), set()

    def read(self, path):
        for i, (j, ns) in enumerate(zip(self.jars, self.names)):
            if path in ns:
                self.used.add(i)
                return j.read(path)
        return None


def _alpha_info(im):
    """贴图 alpha 统计：(最小 alpha, 是否存在 0 < alpha < 255 的真半透明像素)"""
    raw = im.getchannel("A").tobytes()
    return min(raw), any(0 < a < 255 for a in raw)


def _face_corners(face):
    """面四角坐标的无序集合，用于识别同位叠加面（如不透明主体表面贴一层半透明发光层）"""
    return frozenset((face[6 + i], face[7 + i], face[8 + i]) for i in range(0, 12, 3))


def lift_flat(pos, gap):
    """--贴墙抬起：四角 xyz（方块占 0～16）里和墙平行、离墙不到 gap 像素的面抬到 gap。
    网格的顶点按 1/64 格（0.25 像素）取整（engine/voxel/网格.ts 的 posScale），离墙 0.1 像素的脉络会取整到墙面上，两层抢深度，镜头一动就逐帧闪"""
    for ax in range(3):
        c = pos[ax]
        if any(abs(v - c) > 1e-6 for v in pos[ax::3]): continue
        if 0 < c < gap: pos[ax::3] = [q(gap)] * 4
        elif 16 - gap < c < 16: pos[ax::3] = [q(16 - gap)] * 4
    return pos


class BlockTable:
    def __init__(self, base=None):
        """base：(旧方块表 dict, 旧图集 Image)，增量时旧贴图照旧图集里的像素、旧号"""
        self.rp = TrackedPack([str(j) for j in JARS])
        self.tex, self.tex_idx, self.tex_a, self.tex_semi = [], {}, [], []
        self.part_cache = {}
        self.ff_cache = {}
        self.ber = None
        self.crop_px = None   # 抠出来的实体贴图块：像素 → 贴图号（texture_crop）
        self.lift = 0   # --贴墙抬起（lift_flat）
        if base:
            table, strip = base
            if strip.width != 16 or strip.height != 16 * len(table["贴图"]): sys.exit(f"旧图集 {strip.size} 和旧表的贴图数 {len(table['贴图'])} 对不上（要 16×16 竖排的原版分辨率图集，不是材质包换过的）")
            for i, key in enumerate(table["贴图"]):
                im = strip.crop((0, 16 * i, 16, 16 * i + 16))
                self.tex_idx[key] = i
                self.tex.append((key, im))
                min_a, has_semi = _alpha_info(im)
                self.tex_a.append(min_a)
                self.tex_semi.append(has_semi)
        g = Image.open(io.BytesIO(self.rp.read("assets/minecraft/textures/colormap/grass.png"))).convert("RGBA")
        self.colors = {"默认草": hexc(colormap_color(g, 0.5, 1.0)), "史莱姆": slime_colors(self.rp)}
        self.rp.used.clear()   # 上面读色图不算「用到」

    def texture(self, key):
        if key in self.tex_idx: return self.tex_idx[key]
        ns, path = key.split(":")
        raw = self.rp.read(f"assets/{ns}/textures/{path}.png")
        if raw is None: return None
        im = Image.open(io.BytesIO(raw)).convert("RGBA")
        im = im.crop((0, 0, im.width, im.width))            # 动画贴图只取第一帧
        if im.width != 16: im = im.resize((16, 16), Image.BOX)
        self.tex_idx[key] = len(self.tex)
        self.tex.append((key, im))
        min_a, has_semi = _alpha_info(im)
        self.tex_a.append(min_a)
        self.tex_semi.append(has_semi)
        return self.tex_idx[key]

    def texture_crop(self, key, box, size):
        """实体贴图 key 里 box = (u0, v0, 宽, 高)（贴图像素，按录的时候的贴图尺寸 size；None = 独立贴图，就是 jar 里的原图）那块抠成一张 16×16：
        放左上角，右边、下边照最外一行一列补满（远处取 mip 不混进别的像素）"""
        u0, v0, w, h = box
        ck = f"{key}@{u0},{v0},{w},{h}"
        if ck in self.tex_idx: return self.tex_idx[ck]
        ns, path = key.split(":")
        raw = self.rp.read(f"assets/{ns}/textures/{path}.png")
        if raw is None: return None
        im = Image.open(io.BytesIO(raw)).convert("RGBA")
        if size is not None and list(im.size) != list(size): sys.exit(f"{key} 是 {im.size}，方块实体面.json 录的时候是 {size}（换了分辨率的实体贴图还没做）")
        if w > 16 or h > 16: sys.exit(f"{key} 的一张面用了 {w}×{h} 像素，超过一格贴图")
        tile = Image.new("RGBA", (16, 16))
        tile.paste(im.crop((u0, v0, u0 + w, v0 + h)), (0, 0))
        for x in range(w, 16): tile.paste(tile.crop((w - 1, 0, w, h)), (x, 0))
        for y in range(h, 16): tile.paste(tile.crop((0, h - 1, 16, h)), (0, y))
        # 像素一样的块共用一张：换贴图的一族（床的腿、木架、枕头各色一样）不重复占图集（贴图号只有 12 位）
        if self.crop_px is None: self.crop_px = {im.tobytes(): i for i, (k, im) in enumerate(self.tex) if "@" in k}
        px = tile.tobytes()
        if px in self.crop_px:
            self.tex_idx[ck] = self.crop_px[px]
            return self.tex_idx[ck]
        self.crop_px[px] = len(self.tex)
        self.tex_idx[ck] = len(self.tex)
        self.tex.append((ck, tile))
        min_a, has_semi = _alpha_info(tile)
        self.tex_a.append(min_a)
        self.tex_semi.append(has_semi)
        return self.tex_idx[ck]

    def ber_data(self):
        if self.ber is None: self.ber = json.loads(BER_FACES.read_text(encoding="utf-8"))
        return self.ber

    def ber_quad_faces(self, tex, size, quad, turns=0, tinted=False):
        """录的一张面（游戏坐标、实体贴图像素，见 录方块实体面.py）→ 表里的面：绕 y 轴转 turns 次，用到的贴图那块抠成一格。
        一格贴图只有 16 像素：跨得更宽的（告示牌板子 24、旗面 20 × 40）在面内按格切成几张，每张取自己那块"""
        pts = [(v[0], v[1], v[2]) for v in quad]
        for _ in range(turns): pts = [(16 - z, y, x) for x, y, z in pts]
        uvs = [(v[3], v[4]) for v in quad]
        span = lambda a, b: (abs(uvs[b][0] - uvs[a][0]), abs(uvs[b][1] - uvs[a][1]))
        es, et = span(0, 1), span(0, 3)   # 沿四角 0→1、0→3 两个方向 uv 各跨多少
        ns = nt = 1
        while es[0] / ns + et[0] / nt > 16 + 1e-6 or es[1] / ns + et[1] / nt > 16 + 1e-6:
            if max(es) / ns >= max(et) / nt: ns += 1
            else: nt += 1
        lerp = lambda a, b, k: tuple(x + (y - x) * k for x, y in zip(a, b))
        def at(vals, u, w):   # 四角双线性：0 (0,0) 1 (1,0) 2 (1,1) 3 (0,1)
            return lerp(lerp(vals[0], vals[1], u), lerp(vals[3], vals[2], u), w)
        out, alpha = [], 255
        for a in range(ns):
            for b in range(nt):
                cs = [(a / ns, b / nt), ((a + 1) / ns, b / nt), ((a + 1) / ns, (b + 1) / nt), (a / ns, (b + 1) / nt)]
                sp = [at(pts, u, w) for u, w in cs]
                suv = [at(uvs, u, w) for u, w in cs]
                u0, v0 = math.floor(min(x for x, _ in suv) + 1e-6), math.floor(min(y for _, y in suv) + 1e-6)
                u1, v1 = math.ceil(max(x for x, _ in suv) - 1e-6), math.ceil(max(y for _, y in suv) - 1e-6)
                ti = self.texture_crop(tex, (u0, v0, u1 - u0, v1 - v0), size)
                if ti is None: return None, 0
                alpha = min(alpha, self.tex_a[ti])
                # 场景坐标（x 东、y 北、z 上）；四角倒过来：游戏从外面看逆时针，表里是顺时针（网格.ts 再倒回来）
                sc = [(x, 16 - z, y) for x, y, z in reversed(sp)]
                uv = [(x - u0, y - v0) for x, y in reversed(suv)]
                d1 = [sc[1][k] - sc[0][k] for k in range(3)]
                d2 = [sc[2][k] - sc[0][k] for k in range(3)]
                n = (-(d1[1] * d2[2] - d1[2] * d2[1]), -(d1[2] * d2[0] - d1[0] * d2[2]), -(d1[0] * d2[1] - d1[1] * d2[0]))   # 顺时针，叉积朝里，取反
                ln = math.sqrt(sum(c * c for c in n)) or 1
                dirn = DIRS.get(tuple(round(c / ln) for c in n), "") if max(abs(c) / ln for c in n) > 0.999 else ""
                # 明暗 0：BER 的面游戏里不按方块的朝向压暗（顶点色是白的，和导出网格里录的一样）
                out.append([dirn, "", ti, -1, 1 if tinted else 0, 0] + [q(c) for p in sc for c in p] + [q(c) for p in uv for c in p])
        return out, alpha

    def ber_block(self, name, props):
        """BER 画的方块（见 BER_FACES 前的说明）：照录的面出 block() 那样的条目；不是这类返回 None。
        箱子一族按 facing 转、换各模组的贴图；别的（方块实体面.json 的 状态）照录的那个状态出，套录的换贴图（ber_template），旗帜的旗面染底色（ber_tint）"""
        tex = chest_textures(name)
        if tex:
            kind = props.get("type", "single")
            if kind not in tex: kind = "single"
            model = self.ber_data()["模型"]["箱子"][kind]
            k = (HFACING.index(props.get("facing", "north")) - HFACING.index(model["朝向"])) % 4
            quads = [(tex[kind], model["贴图尺寸"], quad) for quad in model["面"]]
        else:
            rec = ber_state_of(self.ber_data()["状态"], name, props)
            if rec is None: return None
            k, quads = 0, rec
        tint = ber_tint(name)
        faces, alpha = [], 255
        for t, size, quad in quads:
            fs, a = self.ber_quad_faces(t, size, quad, k, bool(tint and tint[1](t, quad)))
            if fs is None: return None
            faces += fs
            alpha = min(alpha, a)
        # 不是整格、碰撞箱也不是整格；游戏里 BER 不做环境光遮蔽。类别同 block()：最透的一张贴图有透明到一半以下的就镂空
        return {"类": "cutout" if alpha < 128 else "solid", "满": False, "遮": False, "光": False, "转": False, "偏": False, "染": tint[0] if tint else None, "面": [faces], "变体": None, "uvlock": False}

    def blockstate(self, name):
        ns, n = name.split(":")
        raw = self.rp.read(f"assets/{ns}/blockstates/{n}.json")
        return json.loads(raw) if raw else None

    def force_field_model(self, name):
        """方块的模型走暮色力场加载器的，返回模型 id（见 FF_EXTRA 前的说明），别的返回 None"""
        if name not in self.ff_cache:
            j, mid = self.blockstate(name), None
            v = next(iter(j["variants"].values()), None) if j and "variants" in j else None
            v = v[0] if isinstance(v, list) else v
            if v and "model" in v:
                m = rid(v["model"])
                raw = self.rp.read("assets/%s/models/%s.json" % tuple(m.split(":")))
                if raw and json.loads(raw).get("loader") == FORCE_FIELD_LOADER: mid = m
            self.ff_cache[name] = mid
        return self.ff_cache[name]

    @staticmethod
    def _entry(a):
        return (rid(a["model"]), a.get("x", 0) // 90 % 4, a.get("y", 0) // 90 % 4, bool(a.get("uvlock", False)))

    def variants(self, name, props):
        """[(模型 id, rx, ry, uvlock), ...]：多部件的方块返回全部满足条件的部件（列表写法的取第一个）；普通方块返回第一个变体，
        另外返回这个状态是不是"几个只差 y 旋转的同一模型"（草方块、泥土）"""
        j = self.blockstate(name)
        if not j: return [], False
        if "variants" in j:
            for key, v in j["variants"].items():
                conds = [c.split("=") for c in key.split(",") if c]
                if all(props.get(k) == val for k, val in conds):
                    vs = v if isinstance(v, list) else [v]
                    if "model" not in vs[0]: return [], False
                    spin = len(vs) == 4 and len({x["model"] for x in vs}) == 1 and len({x.get("y", 0) for x in vs}) == 4
                    return [self._entry(vs[0])], spin
            return [], False
        out = []
        for part in j.get("multipart", []):
            if "when" not in part or when_ok(part["when"], props):
                a = part["apply"]
                out.append(self._entry(a[0] if isinstance(a, list) else a))
        return out, False

    def random_variants(self, name, props):
        """随机模型（照原版 1.20.1 WeightedBakedModel、MultiPartBakedModel，反编译核过）：(模式, [(权重, [(模型 id, rx, ry, uvlock), ...]), ...])，
        不是随机的返回 None。第一项就是 variants() 给的那个。
        模式 0：变体写成列表的；游戏里 种子 = Mth.getSeed(方块坐标)，取 |(int) LegacyRandomSource(种子).nextLong()| % 总权重 按权重挑。
        模式 1：多部件里有部件写成列表的；游戏里先从种子取一个 nextLong 当新种子，每个部件各用一个新的随机源（同一个新种子）照模式 0 挑，
        所以权重表一样的部件挑到同一个下标；不一样的见下面按格摆"""
        j = self.blockstate(name)
        if not j: return None
        if "variants" in j:
            for key, v in j["variants"].items():
                conds = [c.split("=") for c in key.split(",") if c]
                if all(props.get(k) == val for k, val in conds):
                    vs = v if isinstance(v, list) else [v]
                    if len(vs) < 2 or "model" not in vs[0]: return None
                    return 0, [(x.get("weight", 1), [self._entry(x)]) for x in vs]
            return None
        parts = [part["apply"] for part in j.get("multipart", []) if "when" not in part or when_ok(part["when"], props)]
        weighted = [a for a in parts if isinstance(a, list) and len(a) > 1]
        if not weighted: return None
        one = lambda a: a[0] if isinstance(a, list) else a
        weights = [x.get("weight", 1) for x in weighted[0]]
        if all([x.get("weight", 1) for x in a] == weights for a in weighted):
            return 1, [(w, [self._entry(a[i] if isinstance(a, list) and len(a) > 1 else one(a)) for a in parts]) for i, w in enumerate(weights)]
        # 各部件权重表不一样（火、紫颂植株）：随机数对各部件总权重取余，所以按总权重的最小公倍数 L 摆 L 格、每格权重 1，第 s 格各部件取 getWeightedItem(表, s % 总权重)
        def item(a, s):
            if not (isinstance(a, list) and len(a) > 1): return one(a)
            s %= sum(x.get("weight", 1) for x in a)
            for x in a:
                s -= x.get("weight", 1)
                if s < 0: return x
        slots = math.lcm(*(sum(x.get("weight", 1) for x in a) for a in weighted))
        return 1, [(1, [self._entry(item(a, s)) for a in parts]) for s in range(slots)]

    def faces(self, md, rx, ry, uvlock=False):
        """模型的每个元素的每个面 → [朝向, 剔除方向, 贴图, -1, 染, 明暗, 四个角 xyz, 四个角 uv]（照 资源包.quads 的算法，多记 tintindex 和 cullface）；
        uvlock 照原版重算 uv 和贴图转角（见 uvlock_uv）"""
        out = []
        for el in md["elements"] or []:
            F, T, er = el["from"], el["to"], el.get("rotation")
            for d, f in el.get("faces", {}).items():
                t = self.rp.resolve(f["texture"], md["textures"])
                ti = self.texture(t) if t else None
                if ti is None: continue
                n, ua, va = VEC[d], UAX[d], VAX[d]

                # 只在本轮循环里当场调完、不留到循环外，引的循环变量就是本轮的值（ruff B023 误报）
                def corner(su, sv):
                    pt = [0, 0, 0]
                    for ax in range(3):
                        if n[ax]: pt[ax] = T[ax] if n[ax] > 0 else F[ax]
                        for a, sf in ((ua, su), (va, sv)):
                            if a[ax]: pt[ax] = F[ax] + sf * (T[ax] - F[ax]) if a[ax] > 0 else T[ax] - sf * (T[ax] - F[ax])
                    return pt
                cs = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)]
                face_rot = f.get("rotation", 0)
                if uvlock:
                    # 没写 uv 的照原版先按元素边界取（和下面的自动取法逐角一样），再重算。不转的也重算（原版这时把 90°、270° 的贴图转角对调）
                    (u1, v1, u2, v2), face_rot = uvlock_uv(f["uv"] if "uv" in f else uvs_by_face(d, F, T), face_rot, d, rx, ry)
                    uv = [(u1, v1), (u2, v1), (u2, v2), (u1, v2)]
                elif "uv" in f:
                    u1, v1, u2, v2 = f["uv"]
                    uv = [(u1, v1), (u2, v1), (u2, v2), (u1, v2)]
                else:
                    def auto(pt, a): return sum(pt[i] * a[i] for i in range(3)) if sum(a) > 0 else 16 + sum(pt[i] * a[i] for i in range(3))
                    uv = [(auto(c, ua), auto(c, va)) for c in cs]
                k = face_rot // 90
                uv = uv[-k:] + uv[:-k] if k else uv
                pos = []
                for c in cs:
                    c = turn(c, er)
                    c = rot([c[0] / 16 - 0.5, c[1] / 16 - 0.5, c[2] / 16 - 0.5], rx, ry)
                    pos += [q(16 * (c[0] + 0.5)), q(16 * (0.5 - c[2])), q(16 * (c[1] + 0.5))]   # 场景坐标，方块占 0～16
                if self.lift: pos = lift_flat(pos, self.lift)
                nn = white(rot(turn(n, er, vector=True), rx, ry))
                dirn = DIRS.get(tuple(round(v) for v in nn), "") if not er or abs(er["angle"]) < 1e-6 else ""
                cull = DIRS[white(rot(VEC[f["cullface"]], rx, ry))] if f.get("cullface") in VEC else ""   # 原版脚手架写了个 "bottom"，游戏当没写
                fd = f.get("forge_data") or el.get("forge_data") or {}
                cond = el.get("condition")
                code = 1 + 2 * FF_EXTRA.index(cond["direction"]) + (1 if cond["if"] else 0) if cond else el.get("门条件", 0)
                shade = (1 if el.get("shade", True) else 0) + (2 if fd.get("block_light", 0) >= 15 else 0) + 4 * code
                out.append([dirn, cull, ti, -1, 1 if "tintindex" in f else 0, shade] + pos +
                           [q(v) for a, b in uv for v in (a, b)])
        return out

    def model_loader(self, mid):
        raw = self.rp.read("assets/%s/models/%s.json" % tuple(mid.split(":")))
        return json.loads(raw).get("loader") if raw else None

    def door_model(self, j):
        """城堡门（见 DOOR_LOADER 前的说明）：底色四象限在前、符文层 4 × 5 张在后（同一位置后画的盖住先画的，网格里顶点一样、深度一样）"""
        base, over = [], []
        for d in _FACE_DIRS:
            n = VEC[d]
            axis = "xyz"[[i for i in range(3) if n[i]][0]]
            plane = DOOR_PLANE[axis]
            for q in range(4):
                a, b = VEC[plane[q]], VEC[plane[(q + 1) % 4]]
                corner = [(n[i] + a[i] + b[i] + 1) * 8 for i in range(3)]
                F, T = [min(8, c) for c in corner], [max(8, c) for c in corner]
                uv = uvs_by_face(d, F, T)
                base.append({"from": F, "to": T, "faces": {d: {"uv": uv, "texture": "#base", "cullface": d}}})
                for t, (u0, v0, u1, v1) in enumerate(DOOR_LOGIC):
                    remap = [u0 + (u1 - u0) * uv[0] / 16, v0 + (v1 - v0) * uv[1] / 16, u0 + (u1 - u0) * uv[2] / 16, v0 + (v1 - v0) * uv[3] / 16]
                    over.append({"from": F, "to": T, "门条件": 64 + ("xyz".index(axis) * 4 + q) * 5 + t, "faces": {d: {
                        "uv": remap, "texture": "#overlay" if t == 0 else "#overlay_connected", "cullface": d, "tintindex": 0, "forge_data": {"block_light": 15}}}})
        return {"textures": dict(j["textures"]), "elements": base + over, "parents": []}

    def giant_variants(self, mid):
        """巨型方块的 64 个候选（见 GIANT_LOADER 前的说明）：每个 [面]，同一组里挨着的面不出"""
        j = json.loads(self.rp.read("assets/%s/models/%s.json" % tuple(mid.split(":"))) or "{}")
        tex = {**self.rp.model("minecraft:block/cube_all" if "all" in j["textures"] else "minecraft:block/cube")["textures"], **j["textures"]}
        jmod = lambda a, b: int(math.fmod(a, b))   # Java 的 %：余数跟被除数的号
        def offset(side, x, y, z):
            if side in ("up", "down"): ox, oy = jmod(x, 4), jmod((1 if side == "up" else -1) * z + 1, 4)
            elif side in ("north", "south"): ox, oy = jmod(x, 4), jmod(-y, 4)
            else: ox, oy = jmod(z + 1, 4), jmod(-y, 4)
            if side in ("north", "east"): ox = jmod(4 - ox - 1, 4)
            if ox < 0: ox += 16
            if oy < 0: oy += 16
            return ox % 4 * 4, oy % 4 * 4
        out = []
        for gx, gy, gz in itertools.product(range(4), range(4), range(4)):
            faces = {}
            for side in _FACE_DIRS:
                n = VEC[side]
                if all(0 <= p + dn < 4 for p, dn in zip((gx, gy, gz), n)): continue
                m = GIANT_MAGIC[side]
                u, v = offset(side, gx + m[0], gy + m[1], gz + m[2])
                faces[side] = {"uv": [u, v, u + 4, v + 4], "texture": "#all" if "all" in tex else "#" + side, "cullface": side, "tintindex": FACE_ORDINAL[side]}
            out.append(self.faces({"textures": tex, "elements": [{"from": [0, 0, 0], "to": [16, 16, 16], "faces": faces}]}, 0, 0))
        return out

    def part(self, mid, rx, ry, uvlock=False):
        """一个部件（模型 + 旋转 + uvlock）→ (面, 有没有整格的元素, 环境光遮蔽设置或 None, Forge render_type 或 None)；没有可画的面返回 None"""
        k = (mid, rx, ry, uvlock)
        if k in self.part_cache: return self.part_cache[k]
        j = json.loads(self.rp.read("assets/%s/models/%s.json" % tuple(mid.split(":"))) or "{}")
        out, loader = None, j.get("loader")
        if loader == "twilightforest:patch":
            # 暮色森林的苔藓片、三叶草片用自己的模型加载器，没有元素：画成贴地 1 像素高的一层（顶面，按贴图透明度镂空）
            t = self.texture(rid(j["texture"]))
            if t is not None: out = ([["+z", "", t, -1, 0, 1, 0, 16, 1, 16, 16, 1, 16, 0, 1, 0, 0, 1, 0, 0, 16, 0, 16, 16, 0, 16]], False, None, None)
        else:
            if loader == "forge:composite":
                # 几个子模型叠在一起（暮色城堡符文砖 = 砖 + 发光符文层）：按顺序拼，同位置的染色层并成叠加层
                md = {"textures": {}, "elements": [], "parents": []}
                for c in j["children"].values():
                    sub = self.rp.model(c["parent"]) if "parent" in c else {"textures": {}, "elements": None, "parents": []}
                    tx = {**sub["textures"], **c.get("textures", {})}
                    for el in c.get("elements", sub["elements"]) or []:
                        md["elements"].append({**el, "faces": {d: {**f, "texture": self.rp.resolve(f["texture"], tx) or f["texture"]} for d, f in el["faces"].items()}})
            elif loader == GIANT_LOADER:
                # 暮色巨人城堡的巨型方块：粗级、只给 id 查时每格铺一整张；第 0 级照游戏按坐标取 4×4 像素那块（giant_variants）
                md = self.rp.model("minecraft:block/cube_all" if "all" in j["textures"] else "minecraft:block/cube")
                md = {**md, "textures": {**md["textures"], **j["textures"]}}
            elif loader == DOOR_LOADER:
                md = self.door_model(j)
            else:
                md = self.rp.model(mid)
            if md["elements"]:   # 没有元素的（箱子、告示牌这类方块实体画的）不画
                ao, rtype = None, None
                for m in [mid] + md["parents"]:
                    r = self.rp.read("assets/%s/models/%s.json" % tuple(m.split(":")))
                    r = json.loads(r) if r else {}
                    if ao is None and "ambientocclusion" in r: ao = r["ambientocclusion"]
                    if rtype is None and "render_type" in r: rtype = rid(r["render_type"])
                fs = self.faces(md, rx, ry, uvlock)
                # 草方块：同一个位置上的第二个面（带 tintindex 的那层边）并成第一个面的叠加层；带条件的面（城堡门的符文层）要当场取舍，不并。
                # 叠加层满亮的（暮色城堡符文砖的符文层，forge_data block_light 15）把满亮记到并成的面上：有叠加层的面，满亮指叠加层（底层照常受光）
                merged = []
                for f in fs:
                    same = next((g for g in merged if g[6:18] == f[6:18] and g[3] < 0), None)
                    if same is not None and f[4] == 1 and same[4] == 0 and f[5] < 4:
                        same[3] = f[2]
                        same[5] |= f[5] & 2
                        continue
                    merged.append(f)
                if merged: out = (merged, any(e["from"] == [0, 0, 0] and e["to"] == [16, 16, 16] for e in md["elements"]), ao, rtype)
        self.part_cache[k] = out
        return out

    def block(self, state):
        """方块状态 → {类, 满, 遮, 光, 转, 偏, 染, 面: [部件的面, ...]}；画不出来的返回 None"""
        name, props = parse(state)
        fluid = LIQUID.get(name) or (f"tconstruct:fluid/slime/{name[11:-12]}/still" if SLIME_FLUID_RE.match(name) else None)
        if fluid:
            t = self.texture(fluid)
            # 水面：水源方块上面是空气时，游戏画在 8/9 格高（LiquidBlockRenderer）；运行时只画朝上的水面
            h = q(16 * 8 / 9)
            if name == "biomancy:acid_fluid_block":   # 往外流越来越浅，往下落的满格；原版的水一律按水源画，表里早定了
                level = int(props.get("level", 0))
                h = 16 if level >= 8 else q(16 * (8 - level) / 9)
            face = ["+z", "+z", t, -1, 1 if TINT.get(name) else 0, 1, 0, 16, h, 16, 16, h, 16, 0, h, 0, 0, h, 0, 0, 16, 0, 16, 16, 0, 16]
            return {"类": "liquid", "满": False, "遮": False, "光": True, "转": False, "偏": False, "染": TINT.get(name), "面": [[face]]}
        ber = self.ber_block(name, props)
        if ber: return ber
        ff = self.force_field_model(name)
        if ff:
            # 暮色力场（见 FF_EXTRA 前的说明）：端帽、板照状态取舍（skipRender 的 hasKey != supposedToBe），斜角板只留 parents 都连着的，连不连斜角留给网格当场算
            md = self.rp.model(ff)
            conn = {d for d in FF_PRIMARY if props.get(d) == "true"}
            def keep(el):
                c = el.get("condition")
                if not c: return True
                if c["direction"] in FF_PRIMARY: return (c["direction"] in conn) == c["if"]
                return all(p in conn for p in c["parents"])
            fs = self.faces({**md, "elements": [el for el in md["elements"] or [] if keep(el)]}, 0, 0)
            # 模型 render_type translucent、ambientocclusion false；碰撞箱不是整格
            return {"类": "translucent", "满": False, "遮": False, "光": False, "转": False, "偏": False, "染": tint_route(name, props, self.colors), "面": [fs]} if fs else None
        vs, spin = self.variants(name, props)
        parts, full, ao, translucent = [], False, True, name in TRANSLUCENT
        for mid, rx, ry, ul in vs:
            p = self.part(mid, rx, ry, ul)
            if not p: continue
            parts.append(p[0])
            full |= p[1]
            if p[2] is not None: ao = p[2]
            translucent |= p[3] == "minecraft:translucent"
        if not parts: return None
        all_faces = [f for fs in parts for f in fs]
        if translucent:
            # 半透明层关闭 depthWrite 且双面绘制（engine/model/方块拼搭.tsx），整个方块只能进同一个渲染层。
            # 部分模组方块写了 render_type = translucent，但贴图不含任何半透明像素（暮色沃土 uberous_soil、
            # 未激活战利品台 trophy_pedestal[active=false]、匠魂魂玻璃板默认柱子），或只是在完全不透明主体上
            # 同位叠了一层半透明发光花纹（暮色分解台 uncrafting_table、激活战利品台 trophy_pedestal[active=true]）；
            # 若整块判成半透明，不透明主体不写深度会自身背面穿帮、后方半透明物直接透到脸上，因此留回原类别。
            # 像匠魂灵液史莱姆块（ichor_slime）是半透明外壳包着不透明内芯，半透明面不与不透明面重合，不受此拦截。
            semi_faces = [f for f in all_faces if self.tex_semi[f[2]]]
            opaque_corners = {_face_corners(f) for f in all_faces if self.tex_a[f[2]] == 255}
            if not semi_faces or (opaque_corners and all(_face_corners(f) in opaque_corners for f in semi_faces)):
                translucent = False
        alpha = min(self.tex_a[f[2]] for f in all_faces)
        cls = "translucent" if translucent else "cutout" if alpha < 128 else "solid"
        # 随机模型的全部候选（见 random_variants）：每项 (权重, 各部件的面)；类别、满、遮这些照第一项算，候选之间只差模型和转向
        rv = self.random_variants(name, props)
        alts = None
        if rv:
            alts = (rv[0], [(w, [p[0] for p in (self.part(*e) for e in entries) if p]) for w, entries in rv[1]])
            if alts[1][0][1] != parts: sys.exit(f"{state} 随机模型的第一项和 variants() 给的不一样")
        elif len(vs) == 1 and self.model_loader(vs[0][0]) == GIANT_LOADER:
            alts = (2, [(1, [fs]) for fs in self.giant_variants(vs[0][0])])
        return {
            "类": cls,
            "满": full and cls == "solid",
            "遮": full,
            "光": bool(ao),
            "转": spin,
            "偏": cls == "cutout" and not full and any(w in name for w in OFFSET_WORDS),
            "染": tint_route(name, props, self.colors),
            "面": parts,
            "变体": alts,
            "uvlock": any(e[3] for e in vs),
        }


def when_props(j):
    """多部件 blockstates 的 when 里每个属性出现过的值：{属性: {值}}"""
    acc = defaultdict(set)

    def collect(when):
        if "OR" in when or "AND" in when:
            for w in when.get("OR", []) + when.get("AND", []): collect(w)
            return
        for k, v in when.items(): acc[k].update(when_value(v))
    for part in j["multipart"]:
        if "when" in part: collect(part["when"])
    return acc


# 多部件方块里表示"这一面不连"的属性值，when 里不写，要补一个 none（墙的 low/tall、红石线的 side/up、竹叶的 large/small、暮色铁栅栏的柱子和栏杆）；
# 其余属性（axis、facing、花瓣数……）when 里出现的就是全部的值
CONNECT_VALUES = {"low", "tall", "side", "up", "large", "small", "post", "capped", "full", "top", "middle", "bottom"}


def multipart_states(name, j, saved_values, cap=None):
    """多部件方块的全部组合（属性只记 when 里出现的），见文件头。组合数超过 cap 返回 None。
    false、none 排在前面：只给方块 id 不带属性查（体素值 退回这个方块导出的第一个状态）时取到的是什么都不连的那个（栅栏只有柱子）"""
    acc = when_props(j)
    for k, vs in acc.items():
        if vs <= {"true", "false"}: vs |= {"true", "false"}
        elif vs <= CONNECT_VALUES: vs.add("none")
        vs |= saved_values.get((name, k), set())
    keys = sorted(acc)
    doms = [sorted(acc[k], key=lambda v: (v not in ("false", "none"), v)) for k in keys]
    if cap is not None:
        n = 1
        for d in doms: n *= len(d)
        if n > cap: return None
    return [state_name(name, dict(zip(keys, c))) for c in itertools.product(*doms)]


def region_palettes(path):
    """一个区域文件里各区段的调色板：({(名, 属性元组): 区段数}, {群系: 区段数})"""
    st, bi = defaultdict(int), defaultdict(int)
    rx, rz = (int(v) for v in path.name.split(".")[1:3])
    for _, _, c in RD.chunks(str(path.parent), rx * 32, rz * 32, rx * 32 + 31, rz * 32 + 31, skip_arrays=True):
        for sec in c.get("sections", []):
            for p in sec.get("block_states", {}).get("palette", []): st[(p["Name"], tuple(sorted(p.get("Properties", {}).items())))] += 1
            for b in sec.get("biomes", {}).get("palette", []): bi[b] += 1
    return st, bi


def saved_states():
    """`SAVES` 里出现过的全部方块状态（带全部属性）和群系：({(名, 属性元组): 区段数}, {群系: 区段数})。区域文件分给几个进程读"""
    from concurrent.futures import ProcessPoolExecutor
    files = [f for root in SAVES for reg in [root / "region"] + sorted(root.glob("dimensions/*/*/region")) if reg.is_dir() for f in sorted(reg.glob("r.*.mca"))]
    st, bi = defaultdict(int), defaultdict(int)
    with ProcessPoolExecutor(max(1, (os.cpu_count() or 4) - 2)) as ex:
        for s1, b1 in ex.map(region_palettes, files, chunksize=4):
            for k, v in s1.items(): st[k] += v
            for k, v in b1.items(): bi[k] += v
    return st, bi


def slime_colors(rp):
    """匠魂 SlimeColorizer.getColor(色图, x, z) 在一个 512×512 循环里的平均色：
    fx = |256 - |x| % 512| / 256，fz 同理，大的当行、小的当列查 256×256 的色图"""
    out = {}
    for t in ("earth", "sky", "ichor", "ender", "blood"):
        raw = rp.read(f"assets/tconstruct/textures/colormap/{t}_grass_color.png")
        if raw is None: continue   # 没给匠魂的 jar
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        px = im.load()
        f = [abs(f32(f32(256 - f32(x % 512)) / 256)) for x in range(512)]
        s = [0, 0, 0]
        for a in f:
            for b in f:
                hi, lo = (a, b) if a >= b else (b, a)
                c = px[int(f32(lo * 255)), int(f32(hi * 255))]
                for i in range(3): s[i] += c[i]
        out[t] = "#%02x%02x%02x" % tuple(round(v / 512 / 512) for v in s)
    return out


def biome_colors(rp):
    """各 jar 的 data/*/worldgen/biome/*.json → {群系: {草, 叶, 水, 草修饰?, 叶修饰?}}，照 Biome.getGrassColor / getFoliageColor / getWaterColor：
      写了 grass_color / foliage_color 的用它，没写的按温度、湿度查原版色图（温度、湿度是 float，夹到 0～1 再转 double）；
      草：grass_color_modifier 和位置无关的直接算进去（原版 dark_forest，暮色 swamp、dark_forest）；
      叶：暮色森林用 coremod（META-INF/asm/foliage.js）在 BiomeColors 的树叶色里插了 FoliageColorHandler，按群系改树叶色，
        和位置无关的（暮色 swamp、dark_forest）直接算进去；
      随位置变的记在 草修饰 / 叶修饰（草：原版 swamp，暮色 enchanted_forest、dark_forest_center、spooky_forest；叶：暮色后三个），
      lib/体素/群系色.ts 按坐标算，这时 草 / 叶 是改之前的底色。都是照反汇编复刻的"""
    gp = Image.open(io.BytesIO(rp.read("assets/minecraft/textures/colormap/grass.png"))).convert("RGBA")
    fp = Image.open(io.BytesIO(rp.read("assets/minecraft/textures/colormap/foliage.png"))).convert("RGBA")
    POSITION_VARYING = ("twilightforest:enchanted_forest", "twilightforest:dark_forest_center", "twilightforest:spooky_forest")
    out = {}
    for jar in JARS:
        z = zipfile.ZipFile(jar)
        for f in sorted(z.namelist()):
            m = re.fullmatch(r"data/([^/]+)/worldgen/biome/(.+)\.json", f)
            if not m: continue
            name = f"{m.group(1)}:{m.group(2)}"
            b = json.loads(z.read(f))
            e = b["effects"]
            t, d = f32(min(1, max(0, f32(b["temperature"])))), f32(min(1, max(0, f32(b["downfall"]))))
            grass = e["grass_color"] if "grass_color" in e else colormap_color(gp, t, d)
            mod = rid(e.get("grass_color_modifier", "none"))
            if mod == "minecraft:dark_forest": grass = ((grass & 0xFEFEFE) + 0x28340A) >> 1
            elif mod == "twilightforest:swamp": grass = ((colormap_color(gp, f32(0.8), f32(0.9)) & 0xFEFEFE) + 0x4E0E4E) // 2
            elif mod == "twilightforest:dark_forest": grass = ((colormap_color(gp, f32(0.7), f32(0.8)) & 0xFEFEFE) + 0x1E0E4E) // 2
            elif mod not in ("minecraft:none", "minecraft:swamp") + POSITION_VARYING:
                sys.exit(f"{name} 的 grass_color_modifier {mod} 没有照着复刻")
            leaf = e["foliage_color"] if "foliage_color" in e else colormap_color(fp, t, d)
            if name == "twilightforest:swamp": leaf = ((colormap_color(fp, f32(0.8), f32(0.9)) & 0xFEFEFE) + 0x4E0E4E) // 2
            elif name == "twilightforest:dark_forest": leaf = ((colormap_color(fp, f32(0.7), f32(0.8)) & 0xFEFEFE) + 0x1E0E4E) // 2
            c = {"草": hexc(grass), "叶": hexc(leaf), "水": hexc(e["water_color"])}
            if mod in ("minecraft:swamp",) + POSITION_VARYING: c["草修饰"] = mod
            if name in POSITION_VARYING: c["叶修饰"] = name
            out[name] = c
    return out


def read_nbt(path):
    """结构模板 .nbt（gzip 的 NBT）"""
    return RD._nbt(io.BytesIO(gzip.decompress(Path(path).read_bytes())))


def structure_states(path):
    """结构模板里用到的方块状态：{(名, 属性元组): 格数}，不含空气；调色板里有、一格都没用到的不收"""
    d = read_nbt(path)
    cnt = defaultdict(int)
    for b in d["blocks"]: cnt[b["state"]] += 1
    out = defaultdict(int)
    for i, p in enumerate(d["palette"]):
        if cnt[i] and p["Name"] not in AIR: out[(p["Name"], tuple(sorted(p.get("Properties", {}).items())))] += cnt[i]
    return out


def listed_states(path):
    """状态表：一行一个方块状态（带全部属性，同结构模板调色板里的），# 开头和空行不算"""
    out = defaultdict(int)
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        line = line.split("#")[0].strip()
        if not line: continue
        n, p = parse(line)
        out[(n, tuple(sorted(p.items())))] += 1
    return out


AIR = ("minecraft:air", "minecraft:cave_air", "minecraft:void_air")


def collect_sources(a):
    """--存档、--结构、--状态表 里出现过的方块状态（带全部属性）和群系"""
    seen, biomes = defaultdict(int), defaultdict(int)
    if SAVES:
        st, bi = saved_states()
        for k, v in st.items(): seen[k] += v
        for k, v in bi.items(): biomes[k] += v
    for f in a.结构:
        for k, v in structure_states(f).items(): seen[k] += v
    for f in a.状态表:
        for k, v in listed_states(f).items(): seen[k] += v
    return seen, biomes


class Chooser:
    """哪些状态要导：方块 id 的默认状态，和来源里的状态对上表里的哪个键"""
    def __init__(self, T, seen, cap):
        self.T, self.cap, self.kind = T, cap, {}
        self.saved_values = defaultdict(set)
        for (n, props), _ in seen.items():
            for k, v in props: self.saved_values[(n, k)].add(v)

    def info(self, name):
        """(类, 数据)：('variants', 键们) / ('multipart', blockstates) / (None, None)"""
        if name not in self.kind:
            try:
                j = self.T.blockstate(name)
            except ValueError:
                j = None
            if j and "variants" in j:
                # 冰火有两个写坏的键（没有 =），游戏也认不出
                self.kind[name] = ("variants", [k for k in j["variants"] if all("=" in c for c in k.split(",") if c)])
            elif j and "multipart" in j: self.kind[name] = ("multipart", j)
            else: self.kind[name] = (None, None)
        return self.kind[name]

    def defaults(self, name, all_combos):
        """只给方块 id 时导哪些状态。all_combos：多部件不看上限、全部组合都导（原版和暮色）"""
        # 暮色力场：64 种连接都导，「都不连」排第一（只给 id 查时取到它）
        if self.T.force_field_model(name): return [state_name(name, dict(zip(FF_PRIMARY, c))) for c in itertools.product(("false", "true"), repeat=6)]
        # 箱子一族（BER 画的，blockstates 里没有变体）：四个朝向 × 单个、左半、右半都导，朝北的单个排第一
        if chest_textures(name): return [state_name(name, {"facing": f, "type": t}) for f in HFACING for t in ("single", "left", "right")]
        # 逐个状态录的 BER 方块（和套它换贴图的）：录了的状态都导，照录的先后
        base = ber_template(name)[0]
        recorded = [state_name(name, ber_key_props(p)) for n, p in (parse(st) for st in self.T.ber_data()["状态"]) if n == base]
        if recorded: return recorded
        kind, d = self.info(name)
        if kind == "variants": return [f"{name}[{k}]" if k else name for k in (d if len(d) <= 4 else d[:1])]
        if kind == "multipart":
            sts = multipart_states(name, d, self.saved_values, None if all_combos else self.cap)
            return sts if sts is not None else [name]
        return []

    def key(self, name, props):
        """来源里的一个状态（带全部属性）在表里的键：变体的是对上的那个变体，多部件的只记 when 里的属性；这些 jar 里没有这个方块返回 None"""
        kind, d = self.info(name)
        pd = dict(props)
        # 暮色力场：键带 6 个连接属性（不带 waterlogged，游戏里画法和它无关）
        if self.T.force_field_model(name): return state_name(name, {k: pd.get(k, "false") for k in FF_PRIMARY})
        # 箱子一族：键带 facing、type（不带 waterlogged），engine/voxel/真实方块表.ts 的 voxelFromState 照属性对得上
        if chest_textures(name): return state_name(name, {"facing": pd.get("facing", "north"), "type": pd.get("type", "single")})
        if ber_template(name)[0] in ber_recorded_ids(self.T.ber_data()["状态"]): return state_name(name, ber_key_props(pd))
        if kind == "variants":
            k = next((k for k in d if all(pd.get(a) == b for a, b in (c.split("=") for c in k.split(",") if c))), None)
            return None if k is None else f"{name}[{k}]" if k else name
        if kind == "multipart":
            acc = when_props(d)
            return state_name(name, {k: v for k, v in props if k in acc})
        return None


def upper_halves(C, states):
    """双格高的（门、高草、大花）下半格导了，上半格也导；键照 blockstates 里的写法（模组的变体键不一定按字母序）"""
    out = []
    for s in states:
        n, p = parse(s)
        if p.get("half") != "lower": continue
        up = {**p, "half": "upper"}
        out.append(C.key(n, tuple(up.items())) or state_name(n, up))
    return out


def intern_groups(parts, groups, gidx):
    """各部件的面 → 面组号（同样的面组共用，新的追加在后面，旧号不动）"""
    ids = []
    for fs in parts:
        k = json.dumps(fs)
        if k not in gidx:
            gidx[k] = len(groups)
            groups.append(fs)
        ids.append(gidx[k])
    return ids


def block_flags(b): return ["solid", "cutout", "translucent", "liquid"].index(b["类"]) + 4 * b["满"] + 8 * b["遮"] + 16 * b["光"] + 32 * b["转"] + 64 * b["偏"]


def variant_entry(b, groups, gidx):
    """变体表的一条：[模式, [权重, 面组号...], ...]（见文件头）"""
    mode, items = b["变体"]
    return [mode] + [[w] + intern_groups(fs, groups, gidx) for w, fs in items]


def add_blocks(T, states, blocks, groups, gidx, variants):
    """states 里表里还没有的逐个解析、追加进 blocks / groups（随机模型的候选进 variants）；返回 (追加了的, 画不出来的)"""
    added, undrawable = [], []
    for s in dict.fromkeys(states):
        if s in blocks: continue
        try:
            b = T.block(s)
        except Exception as e:  # 少数模组方块的模型写法 资源包.py 解析不了，跳过
            print(f"  {s} 解析失败（{type(e).__name__}: {e}），不画", file=sys.stderr)
            undrawable.append(s)
            continue
        if not b:
            undrawable.append(s)
            continue
        blocks[s] = [block_flags(b), b["染"]] + intern_groups(b["面"], groups, gidx)
        if b.get("变体"): variants[s] = variant_entry(b, groups, gidx)
        added.append(s)
    return added, undrawable


def fill_variants(T, blocks, groups, gidx, variants):
    """--变体：表里已有的状态照现在的规则补随机模型的候选；用了 uvlock 的状态面组按现在的规则（照原版重算 uv）原位重导，体素号不变。
    别的状态现规则算出来的面组和表里不一样的不改（改了就是另一回事），打出来；这些状态也不补候选，免得第一项和粗级画的不一样。
    返回 (补了候选的状态数, uvlock 重导了的, 不一样没改的)"""
    filled, relocked, differs = 0, [], []
    for s, v in blocks.items():
        try:
            b = T.block(s)
        except Exception:  # 和 add_blocks 一样，解析不了的跳过
            continue
        if not b: continue
        ids = intern_groups(b["面"], groups, gidx)
        if ids != v[2:]:
            if not b.get("uvlock"):
                differs.append(s)
                continue
            v[2:] = ids
            relocked.append(s)
        if b.get("变体"):
            entry = variant_entry(b, groups, gidx)
            if variants.get(s) != entry:
                variants[s] = entry
                filled += 1
    return filled, relocked, differs


def check_limits(T, blocks):
    if len(T.tex) >= 4096: sys.exit(f"贴图 {len(T.tex)} 张，超过 4095（engine/voxel/网格.ts 的贴图号只有 12 位）")
    if len(blocks) >= 65535: sys.exit(f"方块状态 {len(blocks)} 种，体素值是 16 位的放不下")


def find_missing(blocks, seen):
    """来源里的每个状态都要查得到（同 engine/voxel/真实方块表.ts 的 voxelFromState：表里同一个方块 id 的状态，属性都和来源里的一样）"""
    by_id = defaultdict(list)
    for s in blocks:
        n, p = parse(s)
        by_id[n].append(p)
    missing = defaultdict(int)
    for (n, props), cnt in seen.items():
        pd = dict(props)
        if n in AIR: continue
        if not any(all(pd.get(k) == v for k, v in p.items()) for p in by_id.get(n, [])): missing[state_name(n, pd)] += cnt
    return missing


NOTE = "sourcing/extract/关键帧方块.py 从原版和模组 jar 里查出来的方块模型和贴图（哪些 jar 见 sourcing/extract.toml 的配方），不要手改"


def write_table(outd, T, groups, blocks, variants):
    strip = Image.new("RGBA", (16, 16 * len(T.tex)))
    for i, (_, im) in enumerate(T.tex): strip.paste(im, (0, 16 * i))
    outd.mkdir(parents=True, exist_ok=True)
    strip.save(outd / "方块表.png")
    out = {"说明": NOTE, "贴图": [k for k, _ in T.tex], "面组": groups, "方块": blocks}
    if variants: out["变体"] = {k: variants[k] for k in blocks if k in variants}   # 照方块的顺序
    json.dump(out, open(outd / "方块表.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))


def write_origin(a, T, files):
    if a.来源:
        used = [T.rp.paths[i] for i in sorted(T.rp.used)]
        for pack, note in a.自制包 or []:   # 自己打的包不是来源，换成包里东西取自的那几个 jar
            if pack in used: used = [p for p in used if p != pack] + [p for p in json.load(open(note, encoding="utf-8")) if p not in used]
        json.dump({str(f): used for f in files}, open(a.来源, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def reclass_translucent(T, blocks):
    """--重判类别：表里已有、照现在的规则（TRANSLUCENT、render_type，且不含半透明像素或仅在不透明主体同位叠层的不判）
    该是半透明却记成镂空、实心的状态，只改标志里的类（满、偏跟着清掉），贴图号、面组号、图集不动。
    11-24 之前的表把染色玻璃记成了镂空（核对-体素教堂 粉色玻璃只剩边框）。改了的状态返回"""
    out = []
    for s, v in blocks.items():
        if v[0] & 3 >= 2: continue
        try:
            b = T.block(s)
        except Exception:  # 和 add_blocks 一样，解析不了的跳过
            continue
        if b and b["类"] == "translucent":
            v[0] = (v[0] & ~(3 | 4 | 64)) | 2
            out.append(s)
    return out


def redo_blocks(T, C, blocks, groups, gidx, patterns, variants):
    """--重导：旧表里方块 id 对上 patterns（fnmatch 通配）的状态照现在的规则重导：键按 Chooser.key 重算（暮色力场从不带属性改成带 6 个连接属性），
    面组追加新的，在原位替换（方块顺序就是体素号，不动）。返回 [(旧键, 新键)] 和这些方块要补在表尾的其余状态（Chooser.defaults）"""
    import fnmatch
    redone, extra, out = [], [], {}
    for s, v in blocks.items():
        n, p = parse(s)
        if not any(fnmatch.fnmatch(n, pat) for pat in patterns):
            out[s] = v
            continue
        k = C.key(n, tuple(p.items())) or s
        b = T.block(k)
        if not b: sys.exit(f"--重导 {s} → {k} 画不出来")
        if k in out or k in blocks and k != s: sys.exit(f"--重导 {s} → {k} 和表里已有的键撞了，体素号会错位")
        out[k] = [block_flags(b), b["染"]] + intern_groups(b["面"], groups, gidx)
        variants.pop(s, None)
        if b.get("变体"): variants[k] = variant_entry(b, groups, gidx)
        redone.append((s, k))
        extra += C.defaults(n, True)
    blocks.clear()
    blocks.update(out)
    return redone, extra


def incremental(a):
    """见文件头「增量」"""
    base_json, base_png = (Path(x) for x in a.基)
    table = json.loads(base_json.read_text(encoding="utf-8"))
    T = BlockTable((table, Image.open(base_png).convert("RGBA")))
    T.lift = a.贴墙抬起
    groups, blocks, variants = table["面组"], table["方块"], table.get("变体", {})
    gidx = {json.dumps(fs): i for i, fs in enumerate(groups)}
    n_tex, n_groups, n_blocks = len(T.tex), len(groups), len(blocks)
    seen, _ = collect_sources(a)
    C = Chooser(T, seen, a.多部件上限)
    known_ids = {s.split("[")[0] for s in blocks}
    states, unknown = [], defaultdict(int)
    for (n, props), cnt in sorted(seen.items()):
        if n in AIR: continue
        s = C.key(n, props)
        if s is None:
            if n not in known_ids: unknown[n] += cnt
            continue
        if n not in known_ids:   # 新方块：先补默认状态，只给 id 查时取到的是它（多部件什么都不连的那个、变体的第一个）
            known_ids.add(n)
            states += C.defaults(n, False)
        states.append(s)
    states += upper_halves(C, states)
    T.rp.used.clear()   # 到这里只查过 blockstates（旧表已有的方块也查），下面真追加、重导时读到的 jar 才算来源
    redone, extra = redo_blocks(T, C, blocks, groups, gidx, a.重导, variants) if a.重导 else ([], [])
    added, undrawable = add_blocks(T, states + extra, blocks, groups, gidx, variants)
    reclassed = reclass_translucent(T, blocks) if a.重判类别 else []
    filled, relocked, differs = fill_variants(T, blocks, groups, gidx, variants) if a.变体 else (0, [], [])
    check_limits(T, blocks)
    outd = Path(a.出)
    outd.mkdir(parents=True, exist_ok=True)
    changed = added or reclassed or redone or filled or relocked
    if changed: write_table(outd, T, groups, blocks, variants)
    else:
        shutil.copyfile(base_json, outd / "方块表.json")
        shutil.copyfile(base_png, outd / "方块表.png")
    write_origin(a, T, [outd / "方块表.json", outd / "方块表.png"] if changed else [])
    print(f"增量：旧表 {n_blocks} 种方块状态、{n_groups} 组面、{n_tex} 张贴图；追加 {len(blocks) - n_blocks} 种状态、{len(groups) - n_groups} 组面、{len(T.tex) - n_tex} 张贴图 → {outd / '方块表.json'}", file=sys.stderr)
    for s in added: print(f"  加 {s}", file=sys.stderr)
    for s, k in redone: print(f"  重导 {s} → {k}", file=sys.stderr)
    if reclassed: print(f"重判类别：{len(reclassed)} 种旧状态改成半透明（{', '.join(reclassed[:5])}{' 等' if len(reclassed) > 5 else ''}）", file=sys.stderr)
    if a.变体:
        print(f"变体：{len(variants)} 种状态有随机模型（这次新补 {filled} 种）；uvlock 原位重导 {len(relocked)} 种（{', '.join(relocked[:5])}{' 等' if len(relocked) > 5 else ''}）", file=sys.stderr)
        if differs: print(f"  现在的规则算出来和表里不一样、没改的 {len(differs)} 种（{', '.join(differs[:8])}{' 等' if len(differs) > 8 else ''}）", file=sys.stderr)
    missing = find_missing(blocks, seen)
    drawn_ids = {s.split("[")[0] for s in blocks}
    print(f"来源里 {len(seen)} 种方块状态；给的 jar 里没有 blockstates 的方块 {len(unknown)} 种，查不到的状态 {len(missing)} 种", file=sys.stderr)
    for n, cnt in sorted(unknown.items()): print(f"  jar 里没有 {n}（{cnt} 格）", file=sys.stderr)
    for s, cnt in sorted(missing.items()):
        n = s.split("[")[0]
        if n in unknown: continue
        print(f"  {'画不出（没有元素，方块实体画的）' if n not in drawn_ids else '缺'} {s}（{cnt} 格）", file=sys.stderr)


def full(a):
    """见文件头「全量」"""
    T = BlockTable()
    seen, saved_biomes = collect_sources(a)
    C = Chooser(T, seen, a.多部件上限)
    # 要导出的状态：jar 里每个 blockstates
    states = []
    for jar in JARS:
        z = zipfile.ZipFile(jar)
        for f in sorted(z.namelist()):
            m = re.fullmatch(r"assets/([^/]+)/blockstates/(.+)\.json", f)
            if not m: continue
            # 原版和暮色的多部件（栅栏、墙、荆棘）世界生成里各种连接都有，全部组合都导；别的模组看上限
            states += C.defaults(f"{m.group(1)}:{m.group(2)}", jar in JARS[:2])
    # 荆棘之地导进来后荆棘各种连接、荆棘玫瑰各个朝向都会有：荆棘（brown_thorns，多部件）3 × 64 种已全导，荆棘玫瑰 6 个朝向（变体多于 4 个只导了第一个）这里补全
    if C.info("twilightforest:thorn_rose")[0]: states += [f"twilightforest:thorn_rose[facing={f}]" for f in ("down", "up", "north", "south", "west", "east")]
    # 来源里有、上面没导到的状态补上
    have = set(states)
    for (n, props), _ in sorted(seen.items()):
        s = C.key(n, props)
        if s is not None and s not in have:
            have.add(s)
            states.append(s)
    states += upper_halves(C, states)
    blocks, groups, gidx, variants = {}, [], {}, {}
    add_blocks(T, states, blocks, groups, gidx, variants)
    check_limits(T, blocks)
    missing = find_missing(blocks, seen)
    biomes = biome_colors(T.rp)
    missing_biomes = sorted(b for b in saved_biomes if b not in biomes)
    outd = Path(a.出)
    write_table(outd, T, groups, blocks, variants)
    json.dump({"说明": "工具/游戏取材/关键帧方块.py 从各 jar 的群系 JSON 算出来的草、树叶、水色，规则见 lib/体素/群系色.ts，不要手改", "群系": biomes},
              open(outd / "群系色.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    write_origin(a, T, [outd / "方块表.json", outd / "方块表.png", outd / "群系色.json"])
    print(f"{len(blocks)} 种方块状态，{len(groups)} 组面，{len(T.tex)} 张贴图 → {outd / '方块表.json'}；{len(biomes)} 个群系 → 群系色.json", file=sys.stderr)
    print(f"来源里 {len(seen)} 种方块状态、{len(saved_biomes)} 个群系；查不到的方块状态 {len(missing)} 种，群系 {len(missing_biomes)} 个 {missing_biomes}", file=sys.stderr)
    for s, cnt in sorted(missing.items()): print(f"  缺 {s}（{cnt} 处）", file=sys.stderr)


def main():
    ap = argparse.ArgumentParser(description="体素世界的方块表（见文件头）")
    ap.add_argument("--jar", action="append", default=[], help="读哪些 jar，按给的顺序查，可以逗号隔开写几个；第一个是原版客户端")
    ap.add_argument("--存档", action="append", default=[], help="存档目录（只读），相对路径相对 ANIM_GAME")
    ap.add_argument("--结构", action="append", default=[], help="结构模板 .nbt")
    ap.add_argument("--状态表", action="append", default=[], help="一行一个方块状态的文本")
    ap.add_argument("--基", nargs=2, metavar=("方块表.json", "方块表.png"), help="增量：在这份旧表后面追加")
    ap.add_argument("--重判类别", action="store_true", help="增量时也把旧表里该是半透明的状态改过来（只改类，号不变；全局表、附加表要一起换，见 reclass_translucent）")
    ap.add_argument("--重导", action="append", default=[], help="增量时把旧表里方块 id 对上这个通配的状态照现在的规则重导（原位换键、换面组，体素号不变，见 redo_blocks）")
    ap.add_argument("--变体", action="store_true", help="增量时给旧表里的状态补随机模型的候选，用了 uvlock 的状态原位重导（见 fill_variants）")
    ap.add_argument("--贴墙抬起", type=float, default=0, help="增量时把新算的、贴着墙的薄面抬到离墙这么多像素（见 lift_flat）")
    ap.add_argument("--多部件上限", type=int, default=256, help="模组的多部件方块组合数超过它就只导不带属性的")
    ap.add_argument("--出", default=str(ROOT / "src/模型/场景/关键帧"))
    ap.add_argument("--来源", help="写产物来源 JSON（anim extract 的 {产物来源}）")
    ap.add_argument("--自制包", action="append", nargs=2, metavar=("包.jar", "取自.json"), help="--jar 里自己打的资源包，和它取自哪些 jar 的清单（JSON 数组）；写产物来源时换成那几个 jar")
    ap.add_argument("--列状态", nargs="+", metavar="结构.nbt", help="只列结构里用到的方块状态")
    a = ap.parse_args()
    if a.列状态:
        acc = defaultdict(int)
        for f in a.列状态:
            for k, v in structure_states(f).items(): acc[k] += v
        for n, props in sorted(acc): print(state_name(n, dict(props)))
        return
    if not a.jar: sys.exit("要 --jar <原版客户端 jar> [--jar <模组 jar>]…（配方里写 {jar:<id>}）")
    JARS[:] = [Path(j) for x in a.jar for j in x.split(",") if j]   # 配方里 {jar:a,b} 展开成逗号隔开的路径
    game = os.environ.get("ANIM_GAME")
    for d in a.存档:
        d = Path(d)
        if not d.is_absolute():
            if not game: sys.exit(f"--存档 {d} 是相对路径，要环境变量 ANIM_GAME")
            d = Path(game) / d
        if not d.is_dir(): sys.exit(f"存档不在：{d}")
        SAVES.append(d)
    (incremental if a.基 else full)(a)


if __name__ == "__main__":
    main()
