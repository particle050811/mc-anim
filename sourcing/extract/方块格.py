"""Sponge .schem（anim world structure 导出的，gzip NBT 版本 3）→ 方块格 JSON，给 engine/voxel/方块格.ts 读。只用标准库。

用法（anim extract 按 sourcing/extract.toml 在暂存目录里调）：
  python 方块格.py <结构.schem> <出.json> <x1> <y1> <z1> <x2> <y2> <z2>
x1～z2 是导出时给 anim world structure 的方块盒（游戏坐标，两端都含）。.schem 里不记世界坐标，导出又会裁到非空方块的包围盒，
所以照这个盒子核大小：对不上（盒子边上一整层是空气被裁掉了）就报错，别让坐标悄悄错位。
出：{"format": "方块格/1", "min": [x, y, z], "size": [宽 x, 高 y, 长 z], "order": "yzx", "palette": [状态串…], "runs": base64}
  palette[0] 是 minecraft:air（结构空位、空气都记成它）；状态串照 .schem 调色表原样（属性按名字排），按格数从多到少排。
  runs：按 (y, z, x) 的顺序（x 变得最快，同 .schem），一段一段写 (调色表号, 连续格数) 两个 LEB128 变长整数，再 base64。
JSON 进打包（asset: 的 .json 内联），古城4x 动作区 421×34×101 约 42 万字节。"""
import base64
import gzip
import io
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import 读区块 as RD

AIR = "minecraft:air"
VOID = {"minecraft:structure_void", "minecraft:air", "minecraft:cave_air", "minecraft:void_air"}


def read_varints(data):
    out, v, shift = [], 0, 0
    for b in data:
        v |= (b & 0x7F) << shift
        if b & 0x80:
            shift += 7
        else:
            out.append(v)
            v, shift = 0, 0
    return out


def write_varint(n, out):
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return


def main():
    if len(sys.argv) != 9:
        sys.exit(__doc__)
    src, dst = sys.argv[1:3]
    x1, y1, z1, x2, y2, z2 = map(int, sys.argv[3:9])
    lo = [min(x1, x2), min(y1, y2), min(z1, z2)]
    want = [abs(x2 - x1) + 1, abs(y2 - y1) + 1, abs(z2 - z1) + 1]
    root = RD._nbt(io.BytesIO(gzip.decompress(Path(src).read_bytes())))
    s = root["Schematic"] if "Schematic" in root else root
    size = [s["Width"] & 0xFFFF, s["Height"] & 0xFFFF, s["Length"] & 0xFFFF]
    if size != want:
        sys.exit(f"{src} 大小 {size}，和给的盒子 {want} 对不上（导出裁掉了边上的空层？）")
    blocks = s["Blocks"] if "Blocks" in s else {"Palette": s["Palette"], "Data": s["BlockData"]}
    by_id = {v: k for k, v in blocks["Palette"].items()}
    names = [by_id[i] for i in range(len(by_id))]
    ids = read_varints(blocks["Data"])
    # 调色表重排：0 = 空气，其余按格数从多到少（游程里常见的号只占一个字节），一样多的按名字排；同一份存档每次导出的号一样
    count = {}
    for v in ids:
        count[v] = count.get(v, 0) + 1
    total = {}
    for i, n in enumerate(names):
        if n not in VOID:
            total[n] = total.get(n, 0) + count.get(i, 0)
    states = sorted((n for n in total if total[n]), key=lambda n: (-total[n], n))
    order = {n: k + 1 for k, n in enumerate(states)}
    remap = [0 if n in VOID or n not in order else order[n] for n in names]
    if len(ids) != size[0] * size[1] * size[2]:
        sys.exit(f"{src} 方块数 {len(ids)} ≠ {size[0]}×{size[1]}×{size[2]}")
    out = bytearray()
    prev, n = None, 0
    for v in ids:
        v = remap[v]
        if v == prev:
            n += 1
            continue
        if prev is not None:
            write_varint(prev, out)
            write_varint(n, out)
        prev, n = v, 1
    write_varint(prev, out)
    write_varint(n, out)
    doc = {"format": "方块格/1", "min": lo, "size": size, "order": "yzx", "palette": [AIR, *states], "runs": base64.b64encode(bytes(out)).decode("ascii")}
    Path(dst).parent.mkdir(parents=True, exist_ok=True)
    Path(dst).write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{dst}：{size[0]}×{size[1]}×{size[2]}，{len(states)} 种状态，{len(out)} 字节游程")


if __name__ == "__main__":
    main()
