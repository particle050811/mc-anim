"""《酒狐不放水》合成树上用的小图标。

用法（anim extract 按 sourcing/extract.toml 在暂存目录里调）：
  python 合成图标.py <client-1.20.1.jar> <神秘农业.jar> <拔刀剑重锋.jar> <产物来源.json>

- 出/小图.png、出/小图表.json：下面 SMALL 里的贴图（花 32 见方，别的 16）拼成一张；表里是 名字: [左, 上, 边长]。几十张小图合成一份资产，代码里引一次就够。
- 出/按钮.png：原版按钮的三种底（按不了、平常、指着），从 gui/widgets.png 切下来，200×60。
- 出/龙蛋.png：block/dragon_egg 那一摞方块，照背包的角度（俯 30 度、转 45 度）光栅化。原图近乎全黑，放在深底上看不见，提亮三倍。
- 出/耀魂结晶.png：item/crystal.obj 配 item/soul.png，从最薄的那一面正着看。游戏里它自己发光，暗处照此提亮。
"""
import io
import json
import math
import sys
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

ICON, SAMPLES = 64, 4
SIZE = ICON * SAMPLES
WIDE = 256
CLIENT, FARMING = "assets/minecraft/textures", "assets/mysticalagriculture/textures"
# 永恒奇点要的二十七种奇点，各自在神秘农业里那种作物的名字；前八种的花和精华配方「催化剂配料」「催化剂产线」已经取过
CROPS = ["glowstone", "coal", "steel", "netherite", "obsidian", "lead", "refined_obsidian", "ice", "osmium", "platinum", "bronze", "electrum", "nickel", "nether_quartz", "aluminum", "silver", "tin", "invar", "uranium"]
# 别的料也是地里种的：肉、石头、末地的东西各有自己的精华
OTHERS = ["nature", "nether", "end", "dirt", "pig", "cow", "sheep", "fish", "rabbit", "chicken", "zombie", "spider", "deepslate", "enderman", "creeper", "skeleton"]
SMALL = (
    [("mysticalagriculture", f"{c}_flower", f"{FARMING}/block/flower/{c}_flower.png") for c in CROPS]
    + [("mysticalagriculture", f"{c}_essence", f"{FARMING}/item/essence/{c}_essence.png") for c in CROPS + OTHERS]
    + [("client", n, f"{CLIENT}/item/{n}.png") for n in ["glowstone_dust", "coal", "quartz"]]
    + [("client", n, f"{CLIENT}/block/{n}.png") for n in ["deepslate", "deepslate_top", "obsidian"]]
)


def rgba(jar: zipfile.ZipFile, entry: str) -> np.ndarray:
    return np.asarray(Image.open(io.BytesIO(jar.read(entry))).convert("RGBA")).astype(np.float64)


class Canvas:
    """带深度的方画布：一次画一个三角形，坐标是画布像素，z 大的在前"""

    def __init__(self) -> None:
        self.color, self.depth = np.zeros((SIZE, SIZE, 4)), np.full((SIZE, SIZE), -np.inf)

    def triangle(self, p: np.ndarray, uv: np.ndarray, texture: np.ndarray, shade: float) -> None:
        x, y, height, width = p[:, 0], p[:, 1], *texture.shape[:2]
        x0, x1, y0, y1 = max(0, int(x.min())), min(SIZE - 1, math.ceil(x.max())), max(0, int(y.min())), min(SIZE - 1, math.ceil(y.max()))
        area = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if x0 > x1 or y0 > y1 or abs(area) < 1e-9:
            return
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / area
        b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / area
        c = 1 - a - b
        u, v = (a * uv[0, k] + b * uv[1, k] + c * uv[2, k] for k in (0, 1))
        texel = texture[np.clip((v * height).astype(int), 0, height - 1), np.clip((u * width).astype(int), 0, width - 1)] * [shade, shade, shade, 1]
        z = a * p[0, 2] + b * p[1, 2] + c * p[2, 2]
        window = np.s_[y0:y1 + 1, x0:x1 + 1]
        seen = (a >= -1e-6) & (b >= -1e-6) & (c >= -1e-6) & (texel[..., 3] > 25) & (z > self.depth[window])
        self.depth[window][seen] = z[seen]
        self.color[window][seen] = texel[seen]

    def save(self, path: str) -> None:
        cells = self.color.reshape(ICON, SAMPLES, ICON, SAMPLES, 4)
        cover = cells[..., 3:].sum((1, 3))
        color = (cells[..., :3] * cells[..., 3:]).sum((1, 3)) / np.maximum(cover, 1e-9)
        out = np.concatenate([color, cover / SAMPLES**2], -1)
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8), "RGBA").save(path)


def small_sheet(jars: dict[str, zipfile.ZipFile]) -> None:
    images = [(name, Image.open(io.BytesIO(jars[jar].read(entry))).convert("RGBA")) for jar, name, entry in SMALL]
    if odd := [name for name, image in images if image.size not in ((16, 16), (32, 32))]:
        raise SystemExit(f"只收 16、32 见方的贴图：{odd}")
    table, x, y, row = {}, 0, 0, 0
    # 大的在前，一行行往下排，同一行一样高
    for name, image in sorted(images, key=lambda pair: -pair[1].width):
        if x + image.width > WIDE or (x and image.width != row):
            x, y = 0, y + row
        row, table[name], x = image.width, [x, y, image.width], x + image.width
    sheet = Image.new("RGBA", (WIDE, y + row))
    for name, image in images:
        sheet.paste(image, tuple(table[name][:2]))
    sheet.save("出/小图.png")
    Path("出/小图表.json").write_text(json.dumps(table) + "\n", encoding="utf-8")


def buttons(jar: zipfile.ZipFile) -> None:
    Image.open(io.BytesIO(jar.read(f"{CLIENT}/gui/widgets.png"))).convert("RGBA").crop((0, 46, 200, 106)).save("出/按钮.png")


def dragon_egg(jar: zipfile.ZipFile) -> None:
    texture = rgba(jar, "assets/minecraft/textures/block/dragon_egg.png")
    texture[..., :3] = texture[..., :3] * 3 + 30
    canvas, scale, half = Canvas(), SIZE / 16 * 0.74, math.sqrt(0.5)
    cos, sin = math.cos(math.radians(30)), math.sin(math.radians(30))

    def project(x: float, y: float, z: float) -> list[float]:
        x, y, z = x - 8, y - 8, z - 8
        across, along = (x - z) * half, (x + z) * half
        return [SIZE / 2 + across * scale, SIZE / 2 - (y * cos - along * sin) * scale, y * sin + along * cos]

    for element in json.loads(jar.read("assets/minecraft/models/block/dragon_egg.json"))["elements"]:
        (x0, y0, z0), (x1, y1, z1) = element["from"], element["to"]
        faces = {
            "up": ([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], 1.0),
            "south": ([(x0, y1, z1), (x1, y1, z1), (x1, y0, z1), (x0, y0, z1)], 0.8),
            "east": ([(x1, y1, z1), (x1, y1, z0), (x1, y0, z0), (x1, y0, z1)], 0.62),
        }
        for side, (corners, shade) in faces.items():
            u0, v0, u1, v1 = (q / 16 for q in element["faces"][side]["uv"])
            p, uv = np.array([project(*c) for c in corners]), np.array([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
            for order in ([0, 1, 2], [0, 2, 3]):
                canvas.triangle(p[order], uv[order], texture, shade)
    canvas.save("出/龙蛋.png")


def soul_crystal(jar: zipfile.ZipFile) -> None:
    texture = rgba(jar, "assets/slashblade/textures/item/soul.png")
    texture[..., :3] = 255 * (texture[..., :3] / 255) ** 0.5
    points, uvs, faces = [], [], []
    for line in jar.read("assets/slashblade/models/item/crystal.obj").decode("utf8", "replace").splitlines():
        words = line.split()
        if words[:1] == ["v"]:
            points.append([float(x) for x in words[1:4]])
        elif words[:1] == ["vt"]:
            uvs.append([float(x) for x in words[1:3]])
        elif words[:1] == ["f"]:
            faces.append([[int(x) for x in w.split("/")[:2]] for w in words[1:]])
    corners, coords = np.array(points), np.array(uvs)
    used = corners[sorted({v - 1 for f in faces for v, _ in f})]
    low, high = used.min(0), used.max(0)
    # 最薄的轴朝着眼睛，最长的轴竖着
    front, side, up = np.argsort(high - low)
    scale, middle = SIZE * 0.96 / (high - low)[up], (low + high) / 2
    canvas = Canvas()
    for face in faces:
        for k in range(1, len(face) - 1):
            picked = [face[0], face[k], face[k + 1]]
            q = np.array([corners[v - 1] for v, _ in picked]) - middle
            p = np.stack([SIZE / 2 + q[:, side] * scale, SIZE / 2 - q[:, up] * scale, q[:, front]], -1)
            uv = np.array([coords[t - 1] for _, t in picked])
            canvas.triangle(p, np.stack([uv[:, 0] % 1.0000001, (1 - uv[:, 1]) % 1.0000001], -1), texture, 1.0)
    canvas.save("出/耀魂结晶.png")


def main(argv: list[str]) -> None:
    client, farming, slashblade, provenance = argv
    Path("出").mkdir(exist_ok=True)
    jars = {"client": zipfile.ZipFile(client), "mysticalagriculture": zipfile.ZipFile(farming)}
    small_sheet(jars)
    buttons(jars["client"])
    dragon_egg(jars["client"])
    soul_crystal(zipfile.ZipFile(slashblade))
    used = {"出/小图.png": [client, farming], "出/小图表.json": [client, farming], "出/按钮.png": [client], "出/龙蛋.png": [client], "出/耀魂结晶.png": [slashblade]}
    Path(provenance).parent.mkdir(parents=True, exist_ok=True)
    Path(provenance).write_text(json.dumps(used, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1:])
