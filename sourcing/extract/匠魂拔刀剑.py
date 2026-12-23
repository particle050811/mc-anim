"""拔刀剑锻造台（《酒狐不放水》锻刀）要的两张图集：十八格部件、左边工具格里的拔刀剑图标。

用法（anim extract 按 sourcing/extract.toml 在暂存目录里调）：
  python 匠魂拔刀剑.py <slashbladetic> <匠魂2> <匠魂3> <ticex> <cloudertinker> <tinkersinnovation> <拔刀剑重锋> <无尽拔刀剑> <产物来源.json>

- 部件.png：一行一格，次序照 PARTS（和 锻刀/部件表.ts 的 sheetRow 对着），横向九帧。部件是灰度图，照各材料自己的
  assets/<模组>/tinkering/materials/<材料>.json 里那张「灰阶 → 颜色或贴图」表换色，中间线性插值，和游戏里现生成的一样。
  只有无尽是动图（九帧，帧序在 ticex 的 infinity_medium.png.mcmeta），别的材料九帧都一样。
- 刀图标.png：六列，每格 128 像素。拔刀剑在物品栏里不是平面贴图，是 obj 里 item_blade、item_blade_luminous 这几组按正交投影画的，
  ±62.5 单位正好一格；这里照样光栅化一遍（四倍超采样），次序是 BASE、重锋的全部命名刀（按文件名）、无尽拔刀剑模组的两把。
"""
import io
import json
import math
import sys
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

SLASHBLADETIC = "assets/slashbladetic/textures/items/parts/slashblade.{}.png"
PARTS = [  # (部件, 材料所在模组, 材料)
    ("tough_rod", "ticex", "infinity"),
    ("handle", "cloudertinker", "blue_fiery"),
    ("wide_guard", "ticex", "infinity"),
    ("blade", "cloudertinker", "forestgem"),
    ("blade", "ticex", "infinity"),
    ("blade", "tinkersinnovation", "eternium"),
    ("blade", "tinkersinnovation", "soul_bone"),
    ("blade", "ticex", "crystal_matrix"),
    ("saya", "cloudertinker", "magala"),
    ("saya", "cloudertinker", "chimera"),
    ("saya", "tinkersinnovation", "hostilium"),
    ("saya", "ticex", "astral"),
    ("saya", "ticex", "chaotic"),
    ("saya", "tinkersinnovation", "shulkerate"),
    ("saya", "cloudertinker", "glavenus"),
    ("saya", "ticex", "draconic"),
    ("tough_binding", "ticex", "etheric"),
]
BASE = ["blade", "wood", "bamboo", "silverbamboo", "white"]  # 无名、木偶、竹光、银纸竹光、白鞘：同一个 blade.obj 换贴图
FRAMES, ICON, COLUMNS = 9, 128, 6


def rgba(jar: zipfile.ZipFile, entry: str) -> np.ndarray:
    return np.asarray(Image.open(io.BytesIO(jar.read(entry))).convert("RGBA")).astype(np.float64)


def recolor(part: np.ndarray, jar: zipfile.ZipFile, namespace: str, material: str, frame: int) -> np.ndarray:
    transformer = json.loads(jar.read(f"assets/{namespace}/tinkering/materials/{material}.json"))["generator"]["transformer"]
    stops = []
    for stop in transformer.get("color_mapping", transformer)["palette"]:
        if "path" in stop:
            ns, path = stop["path"].split(":")
            sheet = rgba(jar, f"assets/{ns}/textures/{path}.png")
            top = frame % (sheet.shape[0] // 16) * 16
            color = sheet[top:top + 16, :16, :3]
        else:
            code = stop["color"][-6:]
            color = np.broadcast_to(np.array([int(code[i:i + 2], 16) for i in (0, 2, 4)], float), (16, 16, 3))
        stops.append((stop["grey"], color))
    out = part.copy()
    grey = part[..., 0]
    for (low, dark), (high, light) in zip(stops, stops[1:]):
        inside = (grey >= low) & (grey <= high)
        k = ((grey - low) / (high - low))[..., None]
        out[..., :3] = np.where(inside[..., None], dark * (1 - k) + light * k, out[..., :3])
    return out


def bake(jar: zipfile.ZipFile, model: str, texture: str, samples: int = 4, half: float = 62.5) -> np.ndarray:
    points, uvs, groups, current = [], [], {}, []
    for line in jar.read(model).decode("utf8", "replace").splitlines():
        words = line.split()
        if not words:
            continue
        if words[0] == "v":
            points.append([float(x) for x in words[1:4]])
        elif words[0] == "vt":
            uvs.append([float(x) for x in words[1:3]])
        elif words[0] in ("g", "o"):
            current = groups.setdefault(words[1], [])
        elif words[0] == "f":
            current.append([[int(x) for x in w.split("/")[:2]] for w in words[1:]])
    points, uvs, image = np.array(points), np.array(uvs), rgba(jar, texture)
    height, width = image.shape[:2]
    size = ICON * samples
    color, depth = np.zeros((size, size, 4)), np.full((size, size), -np.inf)
    for face in (f for g in ("item_blade", "item_blade1", "item_blade_luminous") for f in groups.get(g, [])):
        for k in range(1, len(face) - 1):
            corners = (face[0], face[k], face[k + 1])
            p = np.array([points[v - 1] for v, _ in corners])
            t = np.array([uvs[v - 1] for _, v in corners])
            x, y = (p[:, 0] + half) / (2 * half) * size, (half - p[:, 1]) / (2 * half) * size
            x0, x1 = max(0, int(x.min())), min(size - 1, math.ceil(x.max()))
            y0, y1 = max(0, int(y.min())), min(size - 1, math.ceil(y.max()))
            area = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
            if x0 > x1 or y0 > y1 or abs(area) < 1e-9:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / area
            b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / area
            c = 1 - a - b
            u, v = a * t[0, 0] + b * t[1, 0] + c * t[2, 0], a * t[0, 1] + b * t[1, 1] + c * t[2, 1]
            texel = image[np.clip(((1 - v) % 1.0000001 * height).astype(int), 0, height - 1), np.clip((u % 1.0000001 * width).astype(int), 0, width - 1)]
            z = a * p[0, 2] + b * p[1, 2] + c * p[2, 2]
            window = np.s_[y0:y1 + 1, x0:x1 + 1]
            seen = (a >= -1e-6) & (b >= -1e-6) & (c >= -1e-6) & (texel[..., 3] > 25) & (z > depth[window])
            depth[window][seen] = z[seen]
            color[window][seen] = texel[seen]
    alpha = color[..., 3:] / 255
    mean = np.concatenate([color[..., :3] * alpha, alpha], -1).reshape(ICON, samples, ICON, samples, 4).mean((1, 3))
    return np.concatenate([mean[..., :3] / np.maximum(mean[..., 3:], 1e-6), mean[..., 3:] * 255], -1)


def save(pixels: np.ndarray, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(pixels + 0.5, 0, 255).astype(np.uint8), "RGBA").save(path)


def main(argv: list[str]) -> None:
    *files, provenance = argv
    tic, tc2, tc3, ticex, cloudertinker, innovation, resharped, endless = (zipfile.ZipFile(f) for f in files)
    grey = {name: rgba(tic, SLASHBLADETIC.format(name)) for name in ("blade", "handle", "saya")}
    grey["wide_guard"] = rgba(tc2, "assets/tconstruct/textures/items/parts/wide_guard.png")
    grey["tough_rod"] = rgba(tc2, "assets/tconstruct/textures/items/parts/tough_tool_rod.png")
    grey["tough_binding"] = rgba(tc3, "assets/tconstruct/textures/item/tool/parts/tough_binding.png")
    mods = {"ticex": ticex, "cloudertinker": cloudertinker, "tinkersinnovation": innovation}
    save(np.concatenate([np.concatenate([recolor(grey[part], mods[ns], ns, material, f) for f in range(FRAMES)], 1) for part, ns, material in PARTS]), Path("出/部件.png"))

    icons = [bake(resharped, "assets/slashblade/model/blade.obj", f"assets/slashblade/model/{name}.png") for name in BASE]
    at = lambda location: "assets/" + location.replace(":", "/")
    for entry in sorted(n for n in resharped.namelist() if "named_blades/" in n and n.endswith(".json")):
        render = json.loads(resharped.read(entry))["render"]
        icons.append(bake(resharped, at(render.get("model", "slashblade:model/blade.obj")), at(render["texture"])))
    icons += [bake(endless, f"assets/endless_sword/model/{name}.obj", f"assets/endless_sword/model/{name}.png") for name in ("warp_sb", "infinity_sb")]
    sheet = np.zeros((math.ceil(len(icons) / COLUMNS) * ICON, COLUMNS * ICON, 4))
    for i, icon in enumerate(icons):
        y, x = divmod(i, COLUMNS)
        sheet[y * ICON:(y + 1) * ICON, x * ICON:(x + 1) * ICON] = icon
    save(sheet, Path("出/刀图标.png"))
    Path(provenance).parent.mkdir(parents=True, exist_ok=True)
    Path(provenance).write_text(json.dumps({"出/部件.png": files[:6], "出/刀图标.png": files[6:]}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"部件 {len(PARTS)} 种，刀图标 {len(icons)} 把")


if __name__ == "__main__":
    main(sys.argv[1:])
