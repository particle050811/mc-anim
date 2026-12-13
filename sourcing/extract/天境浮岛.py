"""提取「天堂陨落长弓」天境群岛。输入为天陨天境存档的 region、模组 jar、输出 JSON。
地牢按存档 Children 的实际拼法和模组模板逐格比对。金地牢自带的土石岛和银地牢的云台仍算地形。
boxes 是小端 int16 的 base64，每行依次为游戏方块最小 X、Y、Z，三轴格数，调色板下标，地牢编号。
地牢编号 0 为普通方块，1 铜、2 银、3 金。保留完整列高，横向不跨 8 格边，便于按地块断裂。
"""
import argparse
import base64
import gzip
import importlib
import io
import json
from pathlib import Path
import sys
import zipfile

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
reader = importlib.import_module("读区块")

# sourcing/worlds/天陨天境.toml 的「群岛原貌」，上界不含。三轴均用游戏坐标。
X0, Z0, X1, Z1 = -704, -768, 336, 368
FOCUS = (-190, 95, -201)
CELL = 8
TAGS = {"aether:bronze_dungeon": 1, "aether:silver_dungeon": 2, "aether:gold_dungeon": 3}
AIR = {"minecraft:air", "minecraft:void_air", "minecraft:cave_air"}
ROTATIONS = ("NONE", "CLOCKWISE_90", "CLOCKWISE_180", "COUNTERCLOCKWISE_90")
# 结构处理器把同一格换成随机变种。矿石、冰、泥土等穿进隧道时不能只按外框标为建筑。
VARIANTS = {
    "aether:holystone": ("aether:mossy_holystone",),
    "aether:carved_stone": ("aether:sentry_stone", "aether:trapped_carved_stone", "aether:trapped_sentry_stone"),
    "aether:locked_carved_stone": ("aether:locked_sentry_stone",),
    "aether:locked_angelic_stone": ("aether:locked_light_angelic_stone", "aether:trapped_angelic_stone", "aether:trapped_light_angelic_stone"),
    "aether:locked_hellfire_stone": ("aether:locked_light_hellfire_stone",),
}
STONE = {
    "aether:holystone", "aether:mossy_holystone", "aether:aether_dirt", "aether:aether_grass_block",
    "aether:ambrosium_ore", "aether:zanite_ore", "aether:gravitite_ore", "aether:quicksoil",
}


def read_world(region):
    # 内存按 YZX 摆，低字节是材质，高字节留给地牢编号。存档的 section 也是 X 变化最快。
    world = np.zeros((256, Z1 - Z0, X1 - X0), dtype=np.uint16)
    ids = {"minecraft:air": 0}
    structures = []
    count = 0
    top = 0
    for cx, cz, chunk in reader.chunks(region, X0 // 16, Z0 // 16, X1 // 16 - 1, Z1 // 16 - 1):
        if chunk["Status"] != "minecraft:full" or (cx, cz) != (chunk["xPos"], chunk["zPos"]):
            raise ValueError(f"天境区块不完整或坐标不符 {(cx, cz)}")
        count += 1
        for kind, start in chunk["structures"]["starts"].items():
            if kind in TAGS and start["id"] != "INVALID" and start.get("Children"):
                structures.append((kind, [cx, cz], start["Children"]))
        x, z = cx * 16 - X0, cz * 16 - Z0
        for section in chunk["sections"]:
            state = section.get("block_states")
            if not state:
                continue
            names = [p["Name"] for p in state["palette"]]
            indices = [0 if n in AIR else ids.setdefault(n, len(ids)) for n in names]
            if not max(indices):
                continue
            y = section["Y"] * 16
            if not 0 <= y < len(world) or len(ids) > 256:
                raise ValueError(f"天境存档超出高度或材质范围 {(cx, y, cz)}")
            top = max(top, y + 16)
            dest = world[y:y+16, z:z+16, x:x+16]
            if len(indices) == 1:
                dest.fill(indices[0])
                continue
            bits = max(4, (len(indices) - 1).bit_length())
            words = np.asarray(state["data"], dtype=np.uint64)
            shifts = np.arange(64 // bits, dtype=np.uint64) * bits
            slots = ((words[:, None] >> shifts) & ((1 << bits) - 1)).ravel()[:4096]
            dest[:] = np.asarray(indices, dtype=np.uint16)[slots].reshape(16, 16, 16)
    expected = (Z1 - Z0) * (X1 - X0) // 256
    if count != expected or {s[0] for s in structures} != TAGS.keys():
        raise ValueError(f"天陨天境存档不全，区块 {count}/{expected}，地牢 {len(structures)} 座")
    return world[:top], ids, structures


def template_data(jar, name, ids):
    path = "data/aether/structures/" + name.split(":")[1] + ".nbt"
    model = reader._nbt(io.BytesIO(gzip.decompress(jar.read(path))))
    width, height, depth = model["size"]
    cells = np.zeros((height, depth, width), dtype=np.uint8)
    # 行 0 留给没有写入的格子，列 0 是空气。
    allowed = np.zeros((len(model["palette"]) + 1, len(ids)), dtype=bool)
    for row, item in enumerate(model["palette"], 1):
        src = item["Name"]
        for key in (src, *VARIANTS.get(src, ())):
            if key not in AIR and key in ids:
                allowed[row, ids[key]] = True
    for block in model["blocks"]:
        x, y, z = block["pos"]
        cells[y, z, x] = 1 + block["state"]
    return cells, allowed


def tag_dungeons(world, ids, structures, jar):
    cache = {}
    dungeons = []
    for kind, source, children in structures:
        tag = TAGS[kind]
        pieces = [p for p in children if "Template" in p]
        boxes = np.array([p["BB"] for p in children])
        lower, upper = boxes[:, :3].min(0), boxes[:, 3:].max(0)
        for piece in pieces:
            name = piece["Template"]
            if name in ("aether:gold_dungeon/island", "aether:gold_dungeon/stub"):
                continue
            if name not in cache:
                cache[name] = template_data(jar, name, ids)
            cells, allowed = cache[name]
            # BB 已含 RotationPivot 带来的位移。按 BB 最小角贴回旋转后的模板即可。
            grid = np.rot90(cells, -ROTATIONS.index(piece["Rotation"]), axes=(1, 2))
            x, y, z, right, top, back = piece["BB"]
            if grid.shape != (top+1-y, back+1-z, right+1-x):
                raise ValueError(f"结构尺寸与存档不符 {name} {piece['BB']}")
            a, b, c, d = max(x, X0), max(z, Z0), min(right+1, X1), min(back+1, Z1)
            if a >= c or b >= d:
                continue
            view = world[y:top+1, b-Z0:d-Z0, a-X0:c-X0]
            materials = view & 255
            hit = allowed[grid[:, b-z:d-z, a-x:c-x], materials]
            if name.endswith("/chest_room"):
                # 银地牢宝箱会落在 2×2 房间内不同位置。只认实际生成的箱子和拟态箱。
                hit |= (materials == ids.get("minecraft:chest", -1)) | (materials == ids.get("aether:chest_mimic", -1))
            view[hit] |= tag << 8
        x, y, z = lower.tolist()
        right, top, back = upper.tolist()
        left, front = max(x, X0), max(z, Z0)
        view = world[y:top+1, front-Z0:back+1-Z0, left-X0:right+1-X0]
        yy, zz, xx = np.nonzero(view >> 8 == tag)
        if not yy.size:
            raise ValueError(f"地牢未匹配 {kind} {source}")
        actual = [left+xx.min(), y+yy.min(), front+zz.min(), left+xx.max(), y+yy.max(), front+zz.max()]
        dungeons.append(dict(kind=kind, tag=tag, source=source, pieces=len(children), templates=len(pieces),
                             bounds=lower.tolist()+upper.tolist(), taggedBounds=list(map(int, actual)),
                             clipped=x<X0 or z<Z0 or right>=X1 or back>=Z1, blocks=int(yy.size)))
    return dungeons


def sample_step(dungeons):
    # 以每片 8×8 到目标的最近距离判级，建筑和周边逐格，远处只在水平方向抽取真实列。
    z, x = np.mgrid[Z0:Z1:CELL, X0:X1:CELL]

    def distance(x0, z0, x1, z1):
        dx = np.maximum(0, np.maximum(x0 - x - CELL, x - x1))
        dz = np.maximum(0, np.maximum(z0 - z - CELL, z - z1))
        return dx**2 + dz**2

    focus = distance(FOCUS[0], FOCUS[2], FOCUS[0], FOCUS[2])
    # 四处次击的箭尖要落在实地草皮中心，远景抽列可能换成旁边的树冠，或越过薄岛边缘。
    near = np.full_like(x, 2**30)
    for dx, dz in ((123, -223), (82, 289), (-370, -165), (-330, 185)):
        bx, bz = FOCUS[0]+dx, FOCUS[2]+dz
        near = np.minimum(near, distance(bx, bz, bx+1, bz+1))
    for dungeon in dungeons:
        left, _, front, right, _, back = dungeon["bounds"]
        near = np.minimum(near, distance(left, front, right+1, back+1))
    return np.where((focus <= 160**2) | (near <= 12**2), 1,
                    np.where((focus <= 320**2) | (near <= 52**2), 2, 4))


def merge(boxes, axis, other):
    # 先横向接行，再纵向接同长的行。必须同高、同起点、同材料和归属，且留在同一个断裂单元内。
    keys = [other, other+3, 1, 4, 6]
    order = np.lexsort([boxes[k] for k in [axis, *keys]])
    rows = boxes[:, order]
    left, right = rows[:, :-1], rows[:, 1:]
    join = (left[axis]+left[axis+3] == right[axis]) & (left[axis]//CELL == right[axis]//CELL)
    for k in keys:
        join &= left[k] == right[k]
    start = np.r_[0, np.flatnonzero(~join)+1]
    result = rows[:, start]
    result[axis+3] = np.add.reduceat(rows[axis+3], start)
    return result


def pack(world, ids, step, stride):
    tz, tx = np.nonzero(step == stride)
    offsets = np.arange(stride//2, CELL, stride)
    x = tx[:, None, None] * CELL + offsets[None, None, :]
    z = tz[:, None, None] * CELL + offsets[None, :, None]
    tiles = np.ascontiguousarray(world.transpose(1, 2, 0)[z, x])
    # 仅剔除整段完全埋在不透明岩土中的竖柱。所有断面、云层、树和建筑都保留。
    solid = np.zeros(1024, dtype=bool)
    solid[[index for key, index in ids.items() if key in STONE]] = True
    rock = solid[tiles]
    buried = np.zeros_like(rock)
    core = rock[:, 1:-1, 1:-1]
    buried[:, 1:-1, 1:-1, 1:-1] = (
        core[:, :, :, 1:-1] & core[:, :, :, 2:] & core[:, :, :, :-2]
        & rock[:, :-2, 1:-1, 1:-1] & rock[:, 2:, 1:-1, 1:-1]
        & rock[:, 1:-1, :-2, 1:-1] & rock[:, 1:-1, 2:, 1:-1])
    cut = np.ones_like(rock)
    cut[..., 1:] = tiles[..., 1:] != tiles[..., :-1]
    starts = np.flatnonzero(cut)
    height = np.diff(starts, append=tiles.size)
    materials = tiles.ravel()[starts]
    interior = np.logical_and.reduceat(buried.ravel(), starts)
    keep = (materials != 0) & ~interior
    tile, row, col, y = np.unravel_index(starts[keep], tiles.shape)
    x = tx[tile] * CELL + col * stride + X0
    z = tz[tile] * CELL + row * stride + Z0
    width = np.full_like(x, stride)
    columns = np.array([x, y, z, width, height[keep], width, materials[keep]], dtype=np.int16)
    merged = merge(merge(columns, 0, 2), 2, 0)
    boxes = np.vstack([merged[:6], merged[6] & 255, merged[6] >> 8]).T
    print(f"横向步长 {stride} 格，{tx.size} 片，剔除 {interior.sum()} 段内柱，保留 {x.size} 段，合成 {len(boxes)} 盒")
    return boxes


def extract(region, jar_path, output, full=False):
    world, ids, structures = read_world(region)
    with zipfile.ZipFile(jar_path) as jar:
        dungeons = tag_dungeons(world, ids, structures, jar)
    step = sample_step(dungeons)
    if full:
        step.fill(1)
    boxes = np.concatenate([pack(world, ids, step, stride) for stride in np.unique(step)]).astype("<i2")
    for tag in TAGS.values():
        sizes = boxes[boxes[:, 7] == tag, 3:6]
        expected = sum(d["blocks"] for d in dungeons if d["tag"] == tag)
        if np.prod(sizes, axis=1).sum() != expected:
            raise ValueError(f"建筑体素计数不符 {tag}")
    result = dict(palette=list(ids), boxes=base64.b64encode(boxes.tobytes()).decode("ascii"), dungeons=dungeons)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(json.dumps(result, separators=(",", ":")).encode("utf8"))
    print(f"地牢 {len(dungeons)} 座，{len(boxes)} 盒，{len(ids)} 种材质（含空气），{output.stat().st_size} 字节")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("region", type=Path)
    parser.add_argument("jar_path", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--full", action="store_true", help="全域逐列取样")
    extract(**vars(parser.parse_args()))
