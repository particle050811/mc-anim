#!/usr/bin/env python3
"""方块实体渲染器（BER）画的方块（箱子、告示牌、旗帜……）照游戏录下来的面：从 mcai mesh 导出的网格里抠（导出时 BER 照游戏渲染，头文件 sprites 记着每张实体贴图
在网格图集里的位置：图集里的写贴图 id，独立贴图写文件和抠下来的 crop），写成 方块实体面.json，关键帧方块.py 照它给这些方块出面（见那边的 BER_FACES）。
不自己按 ModelPart 推几何：面、uv 朝向、各面用实体贴图的哪一块都是游戏渲染出来的原样。

两路来源：
  箱子一族（模型 箱子）：取自 网格/幽冥高塔（取材客户端 地标片场，箱子 41 个），按贴图名认单个、左半、右半，按锁扣认朝向；关键帧方块.py 转出四个朝向、换贴图套到各模组的箱子。
  别的（状态）：在取材客户端的「方块实体片场」（取材服务端 world 的副本）里照 placements() 一格一个摆好、导成 网格/方块实体片场，逐个状态原样录，不转、不换贴图：
    anim mcai game copyworld name=方块实体片场 from=world；anim mcai game start world=方块实体片场
    uv run -q --no-project python -I sourcing/extract/录方块实体面.py --摆 | sh     # 打出摆方块、挪镜头、导网格的 anim mcai 命令
    anim assets add 网格/方块实体片场/头 …/方块实体片场.json，顶点同理；再跑本脚本（不带 --摆）
旧项目导的网格（娜迦庭院、终焉高原城堡……）头里没有 sprites，抠不了。

用法（仓库根）：uv run -q --no-project python -I sourcing/extract/录方块实体面.py [--出 sourcing/extract/方块实体面.json]
方块实体面.json：{说明, 来源, 模型: {箱子: {类型: {朝向, 贴图尺寸, 面: [[[x, y, z, u, v] × 4], ...]}}}, 状态: {状态: [[贴图, 贴图尺寸|null, [[x, y, z, u, v] × 4]], ...]}}：
坐标是方块本地的游戏坐标（x 东、y 上、z 南，1/16 格），uv 是实体贴图像素，四角照游戏的先后（从外面看逆时针）。贴图尺寸是图集里那张贴图的宽高（独立贴图写 null，按 jar 里的原图）。
"""
import argparse, gzip, json, math, os, struct, subprocess, sys
from collections import defaultdict

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))


def data_root():
    """同 pipeline/环境/配置.ts 的 数据根：ANIM_DATA，没给就是主检出旁边的 mc-anim-data（worktree 共用主检出的）"""
    if os.environ.get("ANIM_DATA"): return os.environ["ANIM_DATA"]
    common = subprocess.run(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    return os.path.join(os.path.dirname(os.path.dirname(common)), "mc-anim-data")


def read_lock_entry(aid):
    shard = os.path.join(ROOT, "assets", "资产锁", aid.split("/", 1)[0] + ".jsonl")
    with open(shard, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            if row.get("id") == aid:
                return row
    raise KeyError(f"资产锁里没有 {aid}（查了 {shard}）")


def asset_bytes(aid):
    lock = read_lock_entry(aid)
    h = lock["sha256"]
    raw = open(os.path.join(data_root(), "store", h[:2], h), "rb").read()
    return gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw


def cells_of(mesh_id):
    """网格里实体贴图的面按所属方块分组：{格: [(贴图 id, 贴图尺寸, 四角[(x, y, z, u, v)])]}；格按面心沿法向往里退 1/64 格落的格（两个半箱的接缝面归各自那格）"""
    head = json.loads(asset_bytes(f"网格/{mesh_id}/头"))
    vb = asset_bytes(f"网格/{mesh_id}/顶点")
    W, H = head["atlas"]
    ox, oy, oz = head["origin"]
    stride = head["vertexBytes"]
    sprites = [s for s in head.get("sprites", []) if "crop" in s or (s.get("atlas") and "blocks" not in s["atlas"])]
    if not sprites: sys.exit(f"网格/{mesh_id} 的头里没有实体贴图（sprites），抠不了")
    out = defaultdict(list)
    for layer in head["layers"]:
        for qi in range(layer["quads"]):
            at = layer["byteOffset"] + qi * 4 * stride
            vs = [struct.unpack_from("<5f", vb, at + k * stride) for k in range(4)]
            cu, cv = sum(v[3] for v in vs) / 4, sum(v[4] for v in vs) / 4
            s = next((s for s in sprites if s["rect"][0] <= cu <= s["rect"][0] + s["rect"][2] and s["rect"][1] <= cv <= s["rect"][1] + s["rect"][3]), None)
            if not s: continue
            p = [(v[0] + ox, v[1] + oy, v[2] + oz) for v in vs]
            a = [p[1][i] - p[0][i] for i in range(3)]
            b = [p[2][i] - p[0][i] for i in range(3)]
            n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
            ln = math.sqrt(sum(x * x for x in n)) or 1
            c = [sum(q[i] for q in p) / 4 - n[i] / ln / 64 for i in range(3)]
            cell = tuple(math.floor(x) for x in c)
            # uv → 实体贴图像素：图集里的贴图照原尺寸放（尺寸 = 它在网格图集里的大小）；独立贴图（名字是文件路径）只抠了用到的 crop 那块，换回原图像素、尺寸按 jar 里的原图
            x, y, w, h = s["rect"]
            if "crop" in s:
                ns, path = s["name"].split(":")
                if not (path.startswith("textures/") and path.endswith(".png")): sys.exit(f"认不得的独立贴图名 {s['name']}")
                tex, size, (cx, cy, cw, ch) = f"{ns}:{path[9:-4]}", None, s["crop"]
                px = [(cx + (v[3] - x) / w * cw, cy + (v[4] - y) / h * ch) for v in vs]
            else:
                tex, size = s["name"], [round(w * W), round(h * H)]
                px = [((v[3] - x) / w * size[0], (v[4] - y) / h * size[1]) for v in vs]
            quad = [[round((q[0] - cell[0]) * 16, 3), round((q[1] - cell[1]) * 16, 3), round((q[2] - cell[2]) * 16, 3), round(u, 3), round(t, 3)] for q, (u, t) in zip(p, px)]
            out[cell].append((tex, size, quad))
    return out


# 箱子的锁扣：贴图左上角 6×5 那块（ChestRenderer 的 lock，texOffs 0,0），锁扣在方块哪一边就是 facing。
# 半个箱子的锁扣在角上（两个半箱各一半），两个轴分不出来：箱体伸到格边的那个轴是连着另一半的，facing 在另一个轴上
def chest_facing(quads):
    lock = [q for _, _, q in quads if all(v[3] <= 6 and v[4] <= 5 for v in q)]
    body = [v for _, _, q in quads if q not in [l for l in lock] for v in q]
    if not lock: return None
    c = [sum(v[i] for q in lock for v in q) / (4 * len(lock)) - 8 for i in (0, 2)]
    reach = [any(v[i] <= 0.01 or v[i] >= 15.99 for v in body) for i in (0, 2)]
    axis = 0 if reach[1] else 2 if reach[0] else (0 if abs(c[0]) > abs(c[1]) else 2)
    k = 0 if axis == 0 else 1
    return ("east" if c[k] > 0 else "west") if axis == 0 else ("south" if c[k] > 0 else "north")


# 方块实体片场里摆哪些（状态, 游戏坐标）：一格一个、隔一格摆在 y 200 的空中（不放支撑，mcai setblock 不发方块更新，告示牌、旗帜不会掉）。
# 先录各地标里有的几类（地标清点见 预览/1202-0648-首帧与方块兼容-六步结果）：告示牌（城堡、隐世之境）、旗帜（城主府书房）、头颅（古城）、床，暮色的蝉（娜迦庭院）。
# 暮色的萤火虫罐、蝉罐整个是方块模型画的（12-02 摆过：没有实体贴图的面），不用录
BASE = (0, 200, 0)
HF = ("north", "east", "south", "west")
STEP = {"north": (0, 0, -1), "east": (1, 0, 0), "south": (0, 0, 1), "west": (-1, 0, 0)}


def placements():
    rows = [
        [f"minecraft:oak_sign[rotation={r},waterlogged=false]" for r in range(16)] + [f"minecraft:oak_wall_sign[facing={f},waterlogged=false]" for f in HF],
        [f"minecraft:white_banner[rotation={r}]" for r in range(16)] + [f"minecraft:white_wall_banner[facing={f}]" for f in HF],
        [f"minecraft:skeleton_skull[rotation={r}]" for r in range(16)] + [f"minecraft:skeleton_wall_skull[facing={f}]" for f in HF],
        [f"twilightforest:cicada[facing={f},waterlogged=false]" for f in ("up", "down") + HF],
    ]
    out = []
    for j, row in enumerate(rows):
        for i, st in enumerate(row): out.append((st, (BASE[0] + 2 * i, BASE[1], BASE[2] + 3 * j)))
    # 床两格：脚那格在前，头那格往 facing 挪一格
    for i, f in enumerate(HF):
        x, y, z = BASE[0] + 4 * i, BASE[1], BASE[2] + 3 * len(rows)
        d = STEP[f]
        out.append((f"minecraft:red_bed[facing={f},occupied=false,part=foot]", (x, y, z)))
        out.append((f"minecraft:red_bed[facing={f},occupied=false,part=head]", (x + d[0], y + d[1], z + d[2])))
    return out


def print_commands():
    ps = placements()
    lo = [min(p[1][k] for p in ps) - 2 for k in range(3)]
    hi = [max(p[1][k] for p in ps) + 2 for k in range(3)]
    print(f"./anim mcai cam pos={(lo[0] + hi[0]) // 2},{hi[1] + 12},{(lo[2] + hi[2]) // 2} pitch=90 yaw=180 dim=minecraft:overworld")
    for st, (x, y, z) in ps: print(f"./anim mcai setblock pos={x},{y},{z} block='{st}'")
    out = os.path.join(data_root(), "run", "extract", "方块实体片场", "方块实体片场")
    print(f"mkdir -p '{os.path.dirname(out)}'")
    print(f"./anim mcai mesh from={lo[0]},{lo[1]},{lo[2]} to={hi[0]},{hi[1]},{hi[2]} out='{out}' merge=0")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--出", default=os.path.join(ROOT, "sourcing", "extract", "方块实体面.json"))
    ap.add_argument("--摆", action="store_true", help="只打出摆方块、挪镜头、导网格的 anim mcai 命令")
    a = ap.parse_args()
    if a.摆: return print_commands()
    mesh = "幽冥高塔"
    cells = cells_of(mesh)
    chest = {}
    picked = {}
    for cell, quads in sorted(cells.items()):
        names = {n for n, _, _ in quads}
        if len(names) != 1: continue
        name = next(iter(names))
        if not name.startswith("minecraft:entity/chest/normal"): continue
        kind = "left" if name.endswith("_left") else "right" if name.endswith("_right") else "single"
        if kind in chest: continue
        facing = chest_facing(quads)
        if not facing: continue
        size = quads[0][1]
        chest[kind] = {"朝向": facing, "贴图尺寸": list(size), "面": [q for _, _, q in quads]}
        picked[kind] = list(cell)
    if set(chest) != {"single", "left", "right"}: sys.exit(f"网格/{mesh} 里没找齐单个、左半、右半的箱子：{sorted(chest)}")
    # 逐个状态（方块实体片场，摆法见 placements）
    states, missing = {}, []
    placed = cells_of("方块实体片场")
    for st, pos in placements():
        qs = placed.get(tuple(pos))
        if not qs: missing.append(st)
        else: states[st] = [[t, size, q] for t, size, q in qs]
    if missing: sys.exit(f"网格/方块实体片场 里这些格没有实体贴图的面：{missing}")
    doc = {
        "说明": "sourcing/extract/录方块实体面.py 从导出网格里抠的方块实体渲染器的面，关键帧方块.py 照它出面，不要手改（格式见那个脚本的文件头）",
        "来源": {"箱子": {"网格": f"网格/{mesh}", "格": picked}, "状态": {"网格": "网格/方块实体片场", "摆法": "录方块实体面.py 的 placements"}},
        "模型": {"箱子": chest},
        "状态": states,
    }
    with open(a.出, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"写了 {a.出}：箱子 " + "、".join(f"{k} {len(v['面'])} 面（朝 {v['朝向']}）" for k, v in chest.items()) + f"；逐个状态 {len(states)} 种")


if __name__ == "__main__":
    main()
