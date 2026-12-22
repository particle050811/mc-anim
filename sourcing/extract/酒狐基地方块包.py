"""酒狐不放水 基地用的补充资源包：游戏里由代码或方块实体画、jar 里没有方块模型的东西（AE 线缆和部件、插了元件的驱动器、
成型的合成 CPU 和量子计算机、装配矩阵玻璃、石英玻璃、高头骨、通用机械管线、pipez 的抽取头、能量立方），照各模组代码里的尺寸写成方块模型；
再加神社要的几样（朱漆木、落叶、白狐像、注连绳、铃），贴图由原版和模组的贴图改色。打成一个 zip 交给 关键帧方块.py 当 jar 读（配方「方块附加-酒狐不放水」）。贴图照旧从各模组的 jar 取，只有要拼、要染的几张在这里生成。
方块名都在 jiuhu_base 下，有哪些状态要出由状态表定（只出表里写到的）。尺寸出处：AE2 15.3.4 的 CableBuilder、CraftingCubeBakedModel、
DriveBakedModel，Goety 2.5.60.6 的 TallSkullModel，Mekanism 10.4.15 的 transmitter_small/large.obj，pipez 1.2.21 的 pipe_*.json。
用法：python 酒狐基地方块包.py --状态表 <txt…> --jar <jar…> --出 <包.jar> [--取自 <json>]
"""
import argparse, io, json, sys, zipfile
from pathlib import Path

from PIL import Image

NS = "jiuhu_base"
DIRS = ("down", "east", "north", "south", "up", "west")  # 属性按字母序写进状态名，和 关键帧方块.py 的 state_name 一致
TURN = {"north": {}, "east": {"y": 90}, "south": {"y": 180}, "west": {"y": 270}, "up": {"x": 270}, "down": {"x": 90}}
AXIS = {"x": {"y": 90}, "y": {"x": 90}, "z": {}}
VEC = {"down": (1, -1), "up": (1, 1), "north": (2, -1), "south": (2, 1), "west": (0, -1), "east": (0, 1)}  # 方向 → (轴, 正负)
COLORS = ("white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray", "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black", "fluix")
FULLBRIGHT = {"block_light": 15, "sky_light": 15}

files = {}   # 包里的路径 → 字节


def put_json(path, obj): files[path] = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()


def put_model(name, textures, elements, **extra):
    put_json(f"assets/{NS}/models/block/{name}.json", {"textures": textures, "elements": elements, **extra})
    return f"{NS}:block/{name}"


def put_texture(name, im):
    b = io.BytesIO()
    im.save(b, "PNG")
    files[f"assets/{NS}/textures/block/{name}.png"] = b.getvalue()
    return f"{NS}:block/{name}"


def box(a, b, tex, faces=DIRS, glow=False, uv=None):
    """一个方盒。uv 给 {面: ([u0, v0, u1, v1], 旋转)}，不给照位置自动取"""
    fs = {}
    for f in faces:
        e = {"texture": tex}
        if uv and f in uv:
            e["uv"] = list(uv[f][0])
            if uv[f][1]: e["rotation"] = uv[f][1]
        if glow: e["forge_data"] = FULLBRIGHT
        fs[f] = e
    return {"from": list(a), "to": list(b), "faces": fs}


def multipart(name, parts):
    """parts：[(条件, 模型 id, 旋转), ...]"""
    put_json(f"assets/{NS}/blockstates/{name}.json", {"multipart": [
        {**({"when": w} if w else {}), "apply": {"model": m, **turn}} for w, m, turn in parts]})


class Jars:
    def __init__(self, paths):
        self.paths, self.used = list(paths), set()
        self.z = [zipfile.ZipFile(p) for p in paths]
        self.names = [set(z.namelist()) for z in self.z]

    def bytes(self, path):
        for i, (z, ns_) in enumerate(zip(self.z, self.names)):
            if path in ns_:
                self.used.add(i)
                return z.read(path)
        sys.exit(f"给的 jar 里没有 {path}")

    def image(self, key):
        ns, p = key.split(":")
        path = f"assets/{ns}/textures/{p}.png"
        return Image.open(io.BytesIO(self.bytes(path))).convert("RGBA")

    def read(self, path):
        return self.bytes(path).decode("utf-8-sig")

    def model(self, mid):
        ns, p = mid.split(":")
        return json.loads(self.read(f"assets/{ns}/models/{p}.json"))


# ---------- AE 线缆和部件 ----------

# 各种显示屏：三层白底贴图各乘一档线缆颜色叠起来（AEColor 的 black/medium/white，这里用 fluix 那一套的紫）
SCREEN = {"term": "terminal", "craft": "crafting_terminal", "pattern": "pattern_encoding_terminal", "access": "pattern_access_terminal"}
SCREEN_TINT = {"dark": 0x5A479E, "medium": 0x915DCD, "bright": 0xE2D3FF}


def make_screens(jars):
    for k, src in SCREEN.items():
        im = Image.new("RGBA", (16, 16), (24, 16, 40, 255))
        for level in ("dark", "medium", "bright"):
            c = SCREEN_TINT[level]
            mask = jars.image(f"ae2:part/{src}_{level}").resize((16, 16), Image.NEAREST)
            flat = Image.new("RGBA", (16, 16), ((c >> 16) & 255, (c >> 8) & 255, c & 255, 255))
            im.paste(flat, (0, 0), mask.getchannel("A"))
        t = put_texture(f"screen_{k}", im)
        put_model(f"part/screen_{k}", {"0": t}, [box((2, 2, -0.02), (14, 14, 0), "#0", ("north",), glow=True)])


# 存量监控器：暗屏上一件物品、底下一行数。{名: (物品贴图, 数)}
MONITOR = {
    "catalyst": ("avaritia:item/resource/infinity/infinity_catalyst", "44"), "infinity": ("avaritia:item/resource/infinity/infinity_ingot", "16"),
    "neutron": ("avaritia:item/resource/neutron/neutron_ingot", "9216"), "crystal": ("avaritia:item/resource/crystal/crystal_matrix_ingot", "640"),
    "singularity": ("avaritia:item/resource/singularity/eternal_singularity", "27"), "star": ("minecraft:item/nether_star", "3072"),
}
GLYPH = {"0": (7, 5, 5, 5, 7), "1": (2, 6, 2, 2, 7), "2": (7, 1, 7, 4, 7), "3": (7, 1, 7, 1, 7), "4": (5, 5, 7, 1, 1), "6": (7, 4, 7, 5, 7), "7": (7, 1, 1, 1, 1), "9": (7, 5, 7, 1, 7)}


def make_monitors(jars):
    dark = put_texture("monitor_dark", Image.new("RGBA", (16, 16), (44, 32, 74, 255)))
    for k, (src, count) in MONITOR.items():
        icon = put_texture(f"monitor_icon_{k}", jars.image(src).crop((0, 0, 16, 16)))  # 动画贴图取第一帧
        text, x = Image.new("RGBA", (16, 16)), 8 - (len(count) * 4 - 1) // 2
        for ch in count:
            for row, bits in enumerate(GLYPH[ch]):
                for col in range(3):
                    if bits >> (2 - col) & 1: text.putpixel((x + col, 10 + row), (226, 211, 255, 255))
            x += 4
        put_model(f"part/monitor_{k}", {"0": dark, "1": icon, "2": put_texture(f"monitor_text_{k}", text)}, [
            box((3, 3, -0.02), (13, 13, 0), "#0", ("north",), glow=True),
            box((4.8, 6, -0.05), (11.2, 12.4, -0.03), "#1", ("north",), glow=True, uv={"north": ([0, 0, 16, 16], 0)}),
            box((3, 3, -0.05), (13, 13, -0.03), "#2", ("north",), glow=True, uv={"north": ([0, 0, 16, 16], 0)})])


PARTS = {
    "import": ("ae2:part/import_bus_base", "ae2:part/import_bus_has_channel"),
    "export": ("ae2:part/export_bus_base", "ae2:part/export_bus_has_channel"),
    "storage": ("ae2:part/storage_bus_base", "ae2:part/storage_bus_has_channel"),
    "iface": ("ae2:part/interface_base", "ae2:part/interface_has_channel"),
    "provider": ("ae2:part/pattern_provider_base", "ae2:part/interface_has_channel"),
    "io": ("advanced_ae:part/import_export_bus_part", "ae2:part/export_bus_has_channel"),
    "power": ("ae2:part/energy_acceptor",),
    "fiber": ("ae2:part/quartz_fiber",),
    "anchor": ("ae2:part/cable_anchor",),
    **{f"mon_{k}": ("ae2:part/monitor_base", f"{NS}:block/part/monitor_{k}") for k in MONITOR},
    **{k: ("ae2:part/display_base", "ae2:part/display_status_has_channel", f"{NS}:block/part/screen_{k}") for k in SCREEN},
}


def make_ae_cables(want):
    """ae_dense_<色>、ae_covered_<色>：shape = core（有芯）或 x、y、z（两头直通）；六个方向 = none | thin | collar | dense | <部件>"""
    used = [n for n in want if n.startswith(("ae_dense_", "ae_covered_"))]
    if not used: return
    side = ("down", "up", "east", "west")
    core_box = {"dense": 3, "covered": 5}
    put_model("cable/dense_core", {}, [box((3, 3, 3), (13, 13, 13), "#core")])
    put_model("cable/covered_core", {}, [box((5, 5, 5), (11, 11, 11), "#core")])
    put_model("cable/dense_line", {}, [box((3, 3, 0), (13, 13, 16), "#line")])
    put_model("cable/covered_line", {}, [box((5, 5, 0), (11, 11, 16), "#line")])
    for size, near in core_box.items():
        put_model(f"cable/{size}_thin", {}, [box((6, 6, 0), (10, 10, near), "#line", side)])
        put_model(f"cable/{size}_collar", {}, [box((6, 6, 4), (10, 10, max(near, 4.01)), "#line", side), box((5, 5, 0), (11, 11, 4), "#line")])
        put_model(f"cable/{size}_dense", {}, [box((4, 4, 0), (12, 12, near), "#wide", side)])
    for n in used:
        size, color = n.split("_", 2)[1], n.split("_", 2)[2]
        if color not in COLORS: sys.exit(f"AE 线缆没有颜色 {color}")
        c = "transparent" if color == "fluix" else color
        tex = {"core": f"ae2:part/cable/core/{'dense_smart' if size == 'dense' else 'covered'}/{c}",
               "line": f"ae2:part/cable/{'dense_covered' if size == 'dense' else 'covered'}/{c}", "wide": f"ae2:part/cable/dense_covered/{c}"}
        thin = {**tex, "line": f"ae2:part/cable/covered/{c}"}

        def child(kind, textures):
            put_json(f"assets/{NS}/models/block/cable/{color}/{size}_{kind}.json", {"parent": f"{NS}:block/cable/{size}_{kind}", "textures": textures})
            return f"{NS}:block/cable/{color}/{size}_{kind}"
        parts = [({"shape": "core"}, child("core", tex), {})]
        parts += [({"shape": a}, child("line", tex), t) for a, t in AXIS.items()]
        for d in DIRS:
            for kind in ("thin", "collar", "dense"): parts.append(({d: kind}, child(kind, thin), TURN[d]))
            for p, models in PARTS.items(): parts += [({d: p}, m, TURN[d]) for m in models]
        multipart(n, parts)


# ---------- 驱动器 ----------

def make_drive(jars, want):
    """drive_<元件>：facing 四向。元件：item（物品）、fluid（流体）、mix"""
    lights = {"green": (96, 255, 120), "blue": (90, 190, 255), "orange": (255, 170, 60)}
    led = {k: put_texture(f"led_{k}", Image.new("RGBA", (16, 16), (*c, 255))) for k, c in lights.items()}
    layout = {"item": ["256k_item"] * 7 + ["64k_item"] * 3, "fluid": ["256k_fluid"] * 4 + ["64k_fluid"] * 4 + [None] * 2, "mix": ["256k_item"] * 4 + ["64k_fluid"] * 2 + ["64k_item"] * 2 + ["256k_item", None]}
    state = ["green", "green", "blue", "green", "orange", "green", "green", "green", "blue", "green"]
    for n in want:
        if not n.startswith("drive_"): continue
        cells = layout[n[6:]]
        tex, els = {f"led_{k}": v for k, v in led.items()}, []
        for i, c in enumerate(cells):
            if not c: continue
            x, y = 9 - (i % 2) * 8, 13 - (i // 2) * 3
            tex[c] = f"ae2:block/drive/cells/{c}_cell"
            els.append(box((x, y, 1), (x + 6, y + 2, 3), f"#{c}", ("north", "up", "down"), uv={"north": ([0, 2, 6, 4], 0), "up": ([0, 0, 6, 2], 0), "down": ([0, 4, 6, 6], 0)}))
            els.append(box((x + 0.5, y + 0.5, 0.95), (x + 1.5, y + 1.5, 1), f"#led_{state[i]}", ("north",), glow=True))
        m = put_model(f"drive/{n}", tex, els)
        multipart(n, [({"facing": d}, mm, TURN[d]) for d in ("north", "east", "south", "west") for mm in ("ae2:block/drive/drive_base", m)])


# ---------- 成型的多方块：合成 CPU、量子计算机 ----------

CPU = {"unit": None, "accelerator": "accelerator", "1k": "1k_storage", "4k": "4k_storage", "16k": "16k_storage", "64k": "64k_storage", "256k": "256k_storage"}


def formed_cube(conn, panel, light, corner, hor, ver, inset=3):
    """成型的多方块里的一格：没连着的面往里缩 3 像素画面板，露在外面的棱、角画边框（CraftingCubeBakedModel）"""
    lo, hi = [0, 0, 0], [16, 16, 16]
    for d in DIRS:
        ax, s = VEC[d]
        if not conn[d]:
            if s < 0: lo[ax] = inset
            else: hi[ax] = 16 - inset
    tex = {"panel": panel, "corner": corner, "hor": hor, "ver": ver}
    els = []
    out = [d for d in DIRS if not conn[d]]
    for d in out:
        els.append(box(lo, hi, "#panel", (d,)))
        if light:
            tex["light"] = light
            a, b = list(lo), list(hi)
            ax, s = VEC[d]
            if s < 0: a[ax] -= 0.02
            else: b[ax] += 0.02
            els.append(box(a, b, "#light", (d,), glow=True))
    for i, d1 in enumerate(out):
        for d2 in out[i + 1:]:
            a1, s1 = VEC[d1]
            a2, s2 = VEC[d2]
            if a1 == a2: continue
            a, b = list(lo), list(hi)
            for ax, s in ((a1, s1), (a2, s2)): a[ax], b[ax] = (0, inset) if s < 0 else (16 - inset, 16)
            third = 3 - a1 - a2
            els.append(box(a, b, "#ver" if third == 1 else "#hor", [f for f in DIRS if VEC[f][0] != third]))
            for d3 in out[i + 1:]:
                a3, s3 = VEC[d3]
                if a3 != third or out.index(d3) < out.index(d2): continue
                a[third], b[third] = (0, inset) if s3 < 0 else (16 - inset, 16)
                els.append(box(a, b, "#corner"))
    return tex, els


def make_formed(want):
    for n, states in want.items():
        if n.startswith("cpu_"):
            k = n[4:]
            panel = "ae2:block/crafting/unit_base" if k == "unit" else "ae2:block/crafting/light_base"
            light = None if k == "unit" else f"ae2:block/crafting/{CPU[k]}_light"
            ring = [f"ae2:block/crafting/ring_{r}" for r in ("corner", "side_hor", "side_ver")]
        elif n == "quantum_shell":
            panel, light = "advanced_ae:block/crafting/quantum_structure_formed", "advanced_ae:block/crafting/quantum_structure_powered"
            ring = [f"advanced_ae:block/crafting/ring_{r}" for r in ("corner", "side_hor", "side_ver")]
        else: continue
        variants = {}
        for props in states:
            conn = {d: props.get(d) == "true" for d in DIRS}
            code = "".join("1" if conn[d] else "0" for d in DIRS)
            variants[",".join(f"{d}={'true' if conn[d] else 'false'}" for d in DIRS)] = {"model": put_model(f"formed/{n}_{code}", *formed_cube(conn, panel, light, *ring))}
        put_json(f"assets/{NS}/blockstates/{n}.json", {"variants": variants})


def make_quantum_bridge(want):
    """成型的量子环：quantum_ring（kind = corner 四角，edge 四边）、quantum_link（正中）。尺寸照 QnbFormedBakedModel，角和边各盖一层发光贴图。环面朝南北"""
    T = {"r": "ae2:block/quantum_ring", "l": "ae2:block/quantum_link", "e": "ae2:block/quantum_ring_light", "c": "ae2:block/quantum_ring_light_corner", "w": "ae2:part/cable/covered/transparent"}
    o = 0.02
    if "quantum_ring" in want:
        edge = [box((0, 2, 2), (16, 14, 14), "#r"), box((2, 0, 2), (14, 16, 14), "#r"), box((2, 2, 0), (14, 14, 16), "#r"), box((-o, -o, -o), (16 + o, 16 + o, 16 + o), "#e", glow=True)]
        corner = [box((2, 2, 2), (14, 14, 14), "#r"), box((2 - o, 2 - o, 2 - o), (14 + o, 14 + o, 14 + o), "#c", glow=True), box((0, 5, 5), (16, 11, 11), "#w"), box((5, 0, 5), (11, 16, 11), "#w")]
        put_json(f"assets/{NS}/blockstates/quantum_ring.json", {"variants": {"kind=edge": {"model": put_model("qnb_edge", T, edge)}, "kind=corner": {"model": put_model("qnb_corner", T, corner)}}})
    if "quantum_link" in want:
        put_json(f"assets/{NS}/blockstates/quantum_link.json", {"variants": {"": {"model": put_model("qnb_link", T, [box((2, 2, 2), (14, 14, 14), "#l"), box((0, 5, 5), (16, 11, 11), "#w"), box((5, 0, 5), (11, 16, 11), "#w")])}}})


# ---------- 连接玻璃 ----------

def make_glass(want):
    """石英玻璃 quartz_glass（框贴图照四边有没有同类分 16 种）和装配矩阵玻璃 matrix_glass（整张 full.png 只留没连着的边）。属性：六个方向连没连"""
    # 每个面贴图的上、右、下、左各朝哪个方向（面从外面看，和原版自动 uv 一致）
    around = {"north": ("up", "west", "down", "east"), "south": ("up", "east", "down", "west"), "west": ("up", "south", "down", "north"),
              "east": ("up", "north", "down", "south"), "up": ("north", "east", "south", "west"), "down": ("south", "east", "north", "west")}
    for n, states in want.items():
        if n not in ("quartz_glass", "matrix_glass"): continue
        variants = {}
        for props in states:
            conn = {d: props.get(d) == "true" for d in DIRS}
            tex, els = {}, []
            for f in DIRS:
                if conn[f]: continue
                up, right, down, left = (not conn[d] for d in around[f])
                if n == "quartz_glass":
                    mask = f"{up:d}{right:d}{down:d}{left:d}"
                    tex["base"] = "ae2:block/glass/quartz_glass_c"
                    els.append(box((0, 0, 0), (16, 16, 16), "#base", (f,)))
                    if mask != "0000":
                        tex[f"f{mask}"] = f"ae2:block/glass/quartz_glass_frame{mask}"
                        els.append(box((0, 0, 0), (16, 16, 16), f"#f{mask}", (f,)))
                else:
                    tex["full"], tex["face"] = "expatternprovider:block/assembler_matrix/glass/full", "expatternprovider:block/assembler_matrix/glass/face_a"
                    els.append(box((0, 0, 0), (16, 16, 16), "#face", (f,)))
                    # 边条：面内坐标 (u, v) 的矩形，贴图取 full.png 同一块
                    for on, (u0, v0, u1, v1) in ((up, (0, 0, 16, 2)), (right, (14, 0, 16, 16)), (down, (0, 14, 16, 16)), (left, (0, 0, 2, 16))):
                        if on: els.append(face_rect(f, u0, v0, u1, v1, "#full"))
            key = ",".join(f"{d}={'true' if conn[d] else 'false'}" for d in DIRS)
            code = "".join("1" if conn[d] else "0" for d in DIRS)
            variants[key] = {"model": put_model(f"glass/{n}_{code}", tex, els)} if els else {"model": put_model("glass/empty", {}, [])}
        put_json(f"assets/{NS}/blockstates/{n}.json", {"variants": variants})


def make_window(want):
    """window：连成一片的大玻璃，只在没有同类的那几条边画一像素黑框，中间一层很淡的蓝；glint = true 的格画两道斜的反光。幕墙和温室用"""
    if "window" not in want: return
    im = Image.new("RGBA", (16, 16))
    for x in range(16):
        for y in range(16):
            if x in (0, 15) or y in (0, 15): im.putpixel((x, y), (34, 29, 32, 255))
            elif (x + y in (12, 13) and 3 < x < 9) or (x + y == 17 and 7 < x < 12): im.putpixel((x, y), (226, 240, 246, 255))
    tex = {"g": put_texture("window", im), "f": put_texture("window_film", Image.new("RGBA", (16, 16), (196, 224, 240, 30)))}
    around = {"north": ("up", "west", "down", "east"), "south": ("up", "east", "down", "west"), "west": ("up", "south", "down", "north"),
              "east": ("up", "north", "down", "south"), "up": ("north", "east", "south", "west"), "down": ("south", "east", "north", "west")}
    variants = {}
    for props in want["window"]:
        conn = {d: props.get(d) == "true" for d in DIRS}
        glint = props.get("glint") == "true"
        els = []
        for f in DIRS:
            if conn[f]: continue
            up, right, down, left = (not conn[d] for d in around[f])
            els.append(face_rect(f, 0, 0, 16, 16, "#f"))
            if glint: els.append(face_rect(f, 3, 3, 13, 13, "#g"))
            for on, r in ((up, (0, 0, 16, 1)), (right, (15, 0, 16, 16)), (down, (0, 15, 16, 16)), (left, (0, 0, 1, 16))):
                if on: els.append(face_rect(f, *r, "#g"))
        key = ",".join(f"{k}={'true' if v else 'false'}" for k, v in sorted({**conn, "glint": glint}.items()))
        code = "".join("1" if conn[d] else "0" for d in DIRS) + ("g" if glint else "")
        # 全连着、又没有反光的格什么都不画：放一片藏在正中的零厚度小片，免得导出时当成查不到
        variants[key] = {"model": put_model(f"glass/window_{code}", tex, els or [box((8, 8, 8), (8.01, 8.01, 8.01), "#g", ("up",))], render_type="minecraft:translucent")}
    put_json(f"assets/{NS}/blockstates/window.json", {"variants": variants})


def face_rect(f, u0, v0, u1, v1, tex):
    """整格面 f 上贴图坐标 [u0, v0, u1, v1] 那一块（从外面看，左上角是原点，和原版自动 uv 一致）"""
    ax, s = VEC[f]
    a, b = [0, 0, 0], [16, 16, 16]
    if f == "north": a[0], b[0], a[1], b[1] = 16 - u1, 16 - u0, 16 - v1, 16 - v0
    elif f == "south": a[0], b[0], a[1], b[1] = u0, u1, 16 - v1, 16 - v0
    elif f == "west": a[2], b[2], a[1], b[1] = u0, u1, 16 - v1, 16 - v0
    elif f == "east": a[2], b[2], a[1], b[1] = 16 - u1, 16 - u0, 16 - v1, 16 - v0
    elif f == "up": a[0], b[0], a[2], b[2] = u0, u1, v0, v1
    else: a[0], b[0], a[2], b[2] = u0, u1, 16 - v1, 16 - v0
    if s < 0: b[ax] = a[ax] = 0
    else: a[ax] = b[ax] = 16
    return box(a, b, tex, (f,), uv={f: ([u0, v0, u1, v1], 0)})


# ---------- 高头骨 ----------

def make_skull(jars, want):
    """tall_skull：facing 是脸朝的方向。头 8×10×8、鼻子 2×4×2，贴图是骷髅村民仆从那张"""
    if "tall_skull" not in want: return
    src = jars.image("goety:entity/servants/skeleton/skeleton_villager_servant")
    a, b = Image.new("RGBA", (16, 16)), Image.new("RGBA", (16, 16))
    a.paste(src.crop((8, 8, 16, 18)), (0, 0))    # 正面 8×10
    a.paste(src.crop((0, 8, 8, 18)), (8, 0))     # 侧面 8×10
    a.paste(src.crop((24, 0, 32, 6)), (0, 10))   # 鼻子：盒 2×4×2 的展开图
    b.paste(src.crop((24, 8, 32, 18)), (0, 0))   # 背面
    b.paste(src.crop((8, 0, 16, 8)), (8, 0))     # 顶面
    t = {"a": put_texture("skull_a", a), "b": put_texture("skull_b", b)}
    head = box((4, 0, 4), (12, 10, 12), "#a", ("north", "east", "west"), uv={"north": ([0, 0, 8, 10], 0), "east": ([8, 0, 16, 10], 0), "west": ([16, 0, 8, 10], 0)})
    back = box((4, 0, 4), (12, 10, 12), "#b", ("south", "up", "down"), uv={"south": ([0, 0, 8, 10], 0), "up": ([8, 0, 16, 8], 0), "down": ([8, 0, 16, 8], 0)})
    nose = box((7, -0.01, 2), (9, 3, 4), "#a", ("north", "east", "west", "up"), uv={"north": ([2, 12, 4, 15], 0), "east": ([0, 12, 2, 15], 0), "west": ([4, 12, 6, 15], 0), "up": ([2, 10, 4, 12], 0)})
    m = put_model("tall_skull", t, [head, back, nose])
    multipart("tall_skull", [({"facing": d}, m, TURN[d]) for d in ("north", "east", "south", "west")])


def make_small_skulls(jars, want):
    """skeleton_skull、wither_skeleton_skull：放在地上的骷髅头（8×8×8，照原版 SkullModel 的贴图展开），facing 是脸朝的方向"""
    for n, src in (("skeleton_skull", "minecraft:entity/skeleton/skeleton"), ("wither_skeleton_skull", "minecraft:entity/skeleton/wither_skeleton")):
        if n not in want: continue
        sheet = jars.image(src)
        a = Image.new("RGBA", (16, 16))
        a.paste(sheet.crop((8, 8, 16, 16)), (0, 0))    # 脸
        a.paste(sheet.crop((0, 8, 8, 16)), (8, 0))     # 侧面
        a.paste(sheet.crop((24, 8, 32, 16)), (0, 8))   # 后脑
        a.paste(sheet.crop((8, 0, 16, 8)), (8, 8))     # 头顶
        t = {"a": put_texture(f"{n}_a", a)}
        m = put_model(n, t, [box((4, 0, 4), (12, 8, 12), "#a", uv={"north": ([0, 0, 8, 8], 0), "east": ([8, 0, 16, 8], 0), "west": ([16, 0, 8, 8], 0), "south": ([0, 8, 8, 16], 0), "up": ([8, 8, 16, 16], 0), "down": ([8, 8, 16, 16], 0)})])
        multipart(n, [({"facing": d}, m, TURN[d]) for d in ("north", "east", "south", "west")])


# ---------- 管线 ----------

MEK = {"universal_cable": ("small", 5), "pressurized_tube": ("small", 5), "mechanical_pipe": ("large", 4), "logistical_transporter": ("large", 4)}


def along(a, b, tex, v0, v1, ends=()):
    """沿北向的一段方管：四个侧面的贴图 u 横着铺满、v 顺着管子从 v0（靠芯）到 v1（靠外）"""
    uv = {"up": ([0, v1, 16, v0], 0), "down": ([0, v0, 16, v1], 0), "east": ([0, v0, 16, v1], 90), "west": ([0, v0, 16, v1], 270)}
    return box(a, b, tex, ("up", "down", "east", "west", *ends), uv=uv)


def make_mek(want):
    """mek_<级>_<种>：六个方向 = none | pipe（同类管）| push（出到机器）| pull（从机器抽）"""
    for n in want:
        if not n.startswith("mek_"): continue
        tier, kind = n[4:].split("_", 1)
        size, e = MEK[kind]
        w = 16 - e
        t = f"mekanism:block/models/multipart/{tier}_{kind}"
        tex = {"side": f"{t}_vertical", "center": t}
        core = put_model(f"mek/{n}_core", tex, [box((e, e, e), (w, w, w), "#center", ("north",), uv={"north": ([0, 0, 16, 16], 0)})])
        pipe = put_model(f"mek/{n}_pipe", tex, [along((e, e, 0), (w, w, e), "#side", 1.3, 14.7)])
        if size == "small":
            push = [along((5, 5, 3), (11, 11, 5), "#side", 1.3, 6.7, ("north",)), along((6, 6, 1), (10, 10, 3), "#side", 6.7, 12, ("north",)), along((7, 7, 0), (9, 9, 1), "#side", 12, 14.7)]
            pull = [along((5, 5, 4), (11, 11, 5), "#side", 1.3, 4, ("north",)), along((6, 6, 2), (10, 10, 4), "#side", 4, 9.3), along((4, 4, 0), (12, 12, 2), "#side", 9.3, 14.7, ("south",))]
        else:
            push = [along((4, 4, 3), (12, 12, 4), "#side", 4, 6, ("north",)), along((5, 5, 1), (11, 11, 3), "#side", 6, 10, ("north",)), along((6, 6, 0), (10, 10, 1), "#side", 10, 12)]
            pull = [along((5, 5, 2), (11, 11, 4), "#side", 4, 8), along((3, 3, 0), (13, 13, 2), "#side", 8, 12, ("south",))]
        arms = {"none": core, "pipe": pipe, "push": put_model(f"mek/{n}_push", tex, push), "pull": put_model(f"mek/{n}_pull", tex, pull)}
        multipart(n, [({d: k}, m, TURN[d]) for d in DIRS for k, m in arms.items()])


def make_pipez(want):
    """pipez_<种>：六个方向 = none | pipe | extract（带抽取头）"""
    for n in want:
        if not n.startswith("pipez_"): continue
        m = f"pipez:block/{n[6:]}_pipe"
        multipart(n, [(None, f"{m}_core", {})] + [({d: "pipe|extract"}, f"{m}_part", TURN[d]) for d in DIRS] + [({d: "extract"}, f"{m}_extract", TURN[d]) for d in DIRS])


# ---------- 能量立方 ----------

def make_energy_cube(jars, want):
    """energy_cube_<级>：框、六面端口和指示灯全开（加载器按各面的进出设置挑，这里按全能进出画），中间补方块实体画的发光芯"""
    tint = {"basic": (90, 230, 110), "advanced": (230, 70, 60), "elite": (70, 120, 240), "ultimate": (200, 90, 230)}
    for n in want:
        if not n.startswith("energy_cube_"): continue
        tier = n[12:]
        base = jars.model("mekanism:block/energy_cube/base")
        els = []
        for k, v in base.items():
            if not isinstance(v, list): continue
            for e in v:
                if "LED" in k or "LED" in e.get("name", "") or "led" in e.get("name", ""): e = {**e, "faces": {f: {**x, "forge_data": FULLBRIGHT} for f, x in e["faces"].items()}}
                els.append(e)
        c = put_texture(f"energy_core_{tier}", Image.new("RGBA", (16, 16), (*tint[tier], 255)))
        els.append(box((5, 5, 5), (11, 11, 11), "#glowcore", glow=True))
        put_json(f"assets/{NS}/blockstates/{n}.json", {"variants": {"": {"model": put_model(n, {**base["textures"], "corner": f"mekanism:block/models/energy_cube_{tier}_corner", "glowcore": c}, els)}}})


# ---------- 神社用的木作和摆件 ----------

def recolor(im, rgb, gamma=1.0, keep=0.0):
    """把一张贴图按明暗重新上色：平均亮度对到 rgb，keep 是留多少原色"""
    im = im.convert("RGBA").crop((0, 0, im.width, im.width)).resize((16, 16), Image.BOX)
    px = list(im.getdata())
    lum = [(0.3 * r + 0.59 * g + 0.11 * b) for r, g, b, a in px]
    mean = sum(lum) / len(lum) or 1
    out = []
    for (r, g, b, a), y in zip(px, lum):
        k = (y / mean) ** gamma
        out.append(tuple(min(255, max(0, round((1 - keep) * c * k + keep * o))) for c, o in zip(rgb, (r, g, b))) + (a,))
    res = Image.new("RGBA", (16, 16))
    res.putdata(out)
    return res


# 上漆的木料：名 → (木板色, 原木色)。朱漆是神社的柱、梁、鸟居，黑漆是栏杆底和器物。底子用原版云杉的木纹
LACQUER = {"vermilion": ((203, 62, 42), (196, 54, 36)), "lacquer": ((44, 38, 40), (38, 32, 35)), "kaya": ((150, 122, 74), (150, 122, 74))}
# 茅草顶（kaya）借同一套形状，底子换成夸克的茅草块
GRAIN = {"kaya": "quark:block/thatch"}


def make_woodsets(jars, want):
    """<漆>_planks、_log（axis）、_stairs、_slab、_fence（四向）：模型全用原版的父模型，只换贴图"""
    for color, (plank_rgb, log_rgb) in LACQUER.items():
        mine = [n for n in want if n.startswith(color + "_")]
        if not mine: continue
        planks = put_texture(f"{color}_planks", recolor(jars.image(GRAIN.get(color, "minecraft:block/spruce_planks")), plank_rgb, 0.8))
        side = put_texture(f"{color}_log", recolor(jars.image("minecraft:block/stripped_spruce_log"), log_rgb, 0.9))
        end = put_texture(f"{color}_log_top", recolor(jars.image("minecraft:block/stripped_spruce_log_top"), log_rgb, 0.8))

        def child(name, parent, tex):
            put_json(f"assets/{NS}/models/block/wood/{color}_{name}.json", {"parent": f"minecraft:block/{parent}", "textures": tex})
            return f"{NS}:block/wood/{color}_{name}"

        def states(name, obj): put_json(f"assets/{NS}/blockstates/{color}_{name}.json", obj)
        all3 = {"bottom": planks, "top": planks, "side": planks}
        full = child("planks", "cube_all", {"all": planks})
        states("planks", {"variants": {"": {"model": full}}})
        up, lie = child("log", "cube_column", {"end": end, "side": side}), child("log_horizontal", "cube_column_horizontal", {"end": end, "side": side})
        states("log", {"variants": {"axis=x": {"model": lie, "x": 90, "y": 90}, "axis=y": {"model": up}, "axis=z": {"model": lie, "x": 90}}})
        states("slab", {"variants": {"type=bottom": {"model": child("slab", "slab", all3)}, "type=top": {"model": child("slab_top", "slab_top", all3)}, "type=double": {"model": full}}})
        base = json.loads(jars.read("assets/minecraft/blockstates/spruce_stairs.json"))
        models = {"straight": child("stairs", "stairs", all3), "inner": child("stairs_inner", "inner_stairs", all3), "outer": child("stairs_outer", "outer_stairs", all3)}
        kind = lambda m: "inner" if m.endswith("_inner") else "outer" if m.endswith("_outer") else "straight"
        states("stairs", {"variants": {k: {**v, "model": models[kind(v["model"])]} for k, v in base["variants"].items()}})
        post, rail = child("fence_post", "fence_post", {"texture": planks}), child("fence_side", "fence_side", {"texture": planks})
        states("fence", {"multipart": [{"apply": {"model": post}}] + [{"when": {d: "true"}, "apply": {"model": rail, "y": y, "uvlock": True}} for d, y in (("north", 0), ("east", 90), ("south", 180), ("west", 270))]})


LITTER = {"maple": ("ars_nouveau:block/red_archwood_leaves", "ars_nouveau:block/red_archwood_leaves_1", "ars_nouveau:block/red_archwood_leaves_2"), "ginkgo": ("goety:block/chorus_leaves", "quark:block/ancient_leaves", "goety:block/chorus_leaves")}


def make_litter(jars, want):
    """litter_<枫|银杏>：贴地一层落叶，n = 0～3 越来越密。从树叶贴图里挑一部分像素留下，其余透明"""
    for n in want:
        if not n.startswith("litter_"): continue
        variants = {}
        for i, share in enumerate((0.16, 0.3, 0.46, 0.66)):
            src = jars.image(LITTER[n[7:]][i % 3]).crop((0, 0, 16, 16))
            im = Image.new("RGBA", (16, 16))
            for y in range(16):
                for x in range(16):
                    # 两三个像素一簇，像一片叶子；同样的输入每次一样
                    h = ((x // 2) * 73856093 ^ (y // 2) * 19349663 ^ (i + 1) * 83492791) & 0xFFFF
                    r, g, b, a = src.getpixel((x, y))
                    if h / 65535 < share and a > 128 and (x + y * 3 + i) % 5: im.putpixel((x, y), (r, g, b, 255))
            t = put_texture(f"{n}_{i}", im)
            variants[f"n={i}"] = [{"model": put_model(f"{n}_{i}", {"0": t}, [box((0, 0.25, 0), (16, 0.25, 16), "#0", ("up", "down"))]), "y": r} for r in (0, 90, 180, 270)]
        put_json(f"assets/{NS}/blockstates/{n}.json", {"variants": variants})


def make_shrine(jars, want):
    """神社摆件：kitsune（石座上的白狐，脖子系红巾）、shimenawa（注连绳：mid 一段、end 收头）、giboshi（栏杆柱头的宝珠）、suzu（拜殿前的大铃和绳）"""
    white = put_texture("fox_white", recolor(jars.image("minecraft:block/calcite"), (236, 232, 226), 0.5))
    red = put_texture("fox_red", recolor(jars.image("minecraft:block/red_wool"), (190, 40, 36), 0.8))
    gold = "minecraft:block/gold_block"
    stone = "minecraft:block/polished_andesite"
    straw = put_texture("straw_rope", recolor(jars.image("minecraft:block/hay_block_side"), (214, 186, 122), 0.7))
    dark = put_texture("ink", Image.new("RGBA", (16, 16), (30, 26, 30, 255)))
    T = {"w": white, "r": red, "g": gold, "s": stone, "h": straw, "k": dark}
    if "kitsune" in want:
        els = [box((2, 0, 2), (14, 3, 14), "#s"), box((3, 3, 3), (13, 5, 13), "#s"),
               box((5.5, 5, 6), (10.5, 12, 11), "#w"), box((5.2, 5, 9), (10.8, 9, 12.5), "#w"),        # 胸、坐着的后臀
               box((5.8, 5, 4.6), (7.4, 11, 6.4), "#w"), box((8.6, 5, 4.6), (10.2, 11, 6.4), "#w"),    # 前腿
               box((5, 11, 5), (11, 12.6, 10.5), "#r"),                                                    # 红巾
               box((5.2, 12.4, 4), (10.8, 16.6, 9), "#w"), box((6.8, 12.6, 1.8), (9.2, 14.4, 4), "#w"), box((7.4, 13.8, 1.6), (8.6, 14.5, 2), "#k"),
               box((5.2, 16.6, 6), (7, 19.6, 7.4), "#w"), box((9, 16.6, 6), (10.8, 19.6, 7.4), "#w"),   # 耳朵
               box((5.6, 14.6, 3.95), (6.8, 15.2, 4), "#k", ("north",)), box((9.2, 14.6, 3.95), (10.4, 15.2, 4), "#k", ("north",)),
               box((6.4, 5.5, 12), (9.6, 9, 14.5), "#w"), box((6, 8, 12.8), (10, 15, 15.4), "#w"), box((6.6, 15, 13.2), (9.4, 17, 15), "#w")]   # 尾巴往上翘
        m = put_model("kitsune", T, els)
        multipart("kitsune", [({"facing": d}, m, TURN[d]) for d in ("north", "east", "south", "west")])
    if "shimenawa" in want:
        twist = [box((-0.2 + i * 4, 9.2 - (i % 2) * 0.6, 5.2), (4.2 + i * 4, 15 - (i % 2) * 0.6, 10.8), "#h") for i in range(4)]
        tassel = [box((6.5, 1.5, 6.5), (9.5, 9.5, 9.5), "#h"), box((2, 3, 7.9), (4.4, 6, 8.1), "#w"), box((3, 0.6, 7.9), (5.4, 3.4, 8.1), "#w"), box((11.6, 3, 7.9), (14, 6, 8.1), "#w"), box((10.6, 0.6, 7.9), (13, 3.4, 8.1), "#w")]
        mid = put_model("shimenawa_mid", T, twist + tassel)
        end = put_model("shimenawa_end", T, [box((0, 10, 6), (5, 14.4, 10), "#h"), box((5, 10.6, 6.6), (9, 13.6, 9.4), "#h")])
        multipart("shimenawa", [({"axis": "x", "part": "mid"}, mid, {}), ({"axis": "z", "part": "mid"}, mid, {"y": 90}), ({"part": "west"}, end, {"y": 180}), ({"part": "east"}, end, {}), ({"part": "south"}, end, {"y": 90}), ({"part": "north"}, end, {"y": 270})])
    if "giboshi" in want:
        put_json(f"assets/{NS}/blockstates/giboshi.json", {"variants": {"": {"model": put_model("giboshi", T, [
            box((5, 0, 5), (11, 1.5, 11), "#k"), box((5.5, 1.5, 5.5), (10.5, 5, 10.5), "#g"), box((6.5, 5, 6.5), (9.5, 6.5, 9.5), "#g"), box((5.6, 6.5, 5.6), (10.4, 10, 10.4), "#g"), box((7, 10, 7), (9, 12, 9), "#g")])}}})
    if "stone_lantern" in want:
        paper = {k: put_texture(f"lantern_paper_{k}", Image.new("RGBA", (16, 16), c)) for k, c in (("warm", (255, 214, 140, 255)), ("soul", (140, 236, 240, 255)))}
        moss = "minecraft:block/mossy_cobblestone"
        lower = [box((1, 0, 1), (15, 3, 15), "#s"), box((3, 3, 3), (13, 5, 13), "#s"), box((5, 5, 5), (11, 14, 11), "#s"), box((4, 14, 4), (12, 16, 12), "#s")]
        variants = {"part=lower": {"model": put_model("stone_lantern_lower", {"s": stone}, lower)}}
        for k, t in paper.items():
            upper = [box((2, 0, 2), (14, 2, 14), "#s"),
                     *[box((x, 2, z), (x + 2, 8, z + 2), "#s") for x in (3, 11) for z in (3, 11)],
                     box((4, 2, 4), (12, 8, 12), "#p", ("north", "south", "east", "west"), glow=True),
                     box((0, 8, 0), (16, 10, 16), "#s"), box((2, 10, 2), (14, 12, 14), "#m"), box((5, 12, 5), (11, 14, 11), "#s"), box((6.5, 14, 6.5), (9.5, 16, 9.5), "#s")]
            variants[f"part={k}"] = {"model": put_model(f"stone_lantern_{k}", {"s": stone, "m": moss, "p": t}, upper)}
        put_json(f"assets/{NS}/blockstates/stone_lantern.json", {"variants": variants})
    if "suzu" in want:
        put_json(f"assets/{NS}/blockstates/suzu.json", {"variants": {
            "part=bell": {"model": put_model("suzu_bell", T, [box((7, 13, 7), (9, 16, 9), "#k"), box((4, 5, 4), (12, 12, 12), "#g"), box((5, 12, 5), (11, 13.4, 11), "#g"), box((3.6, 8, 3.6), (12.4, 9, 12.4), "#g"), box((7, 0, 7), (9, 5, 9), "#r")])},
            "part=rope": {"model": put_model("suzu_rope", T, [box((7, 0, 7), (9, 16, 9), "#r"), box((6.6, 4, 6.6), (9.4, 6, 9.4), "#w"), box((6.6, 11, 6.6), (9.4, 13, 9.4), "#w")])},
            "part=tail": {"model": put_model("suzu_tail", T, [box((7, 6, 7), (9, 16, 9), "#r"), box((6, 1, 6), (10, 7, 10), "#r"), box((6.4, 7, 6.4), (9.6, 8, 9.6), "#g")])}}})


def make_plasma(want):
    """plasma：聚变堆里的等离子球（方块实体画的），三个套着的发光方盒，ring = 0 芯、1 中层、2 外层碎块"""
    if "plasma" not in want: return
    c = {k: put_texture(f"plasma_{k}", Image.new("RGBA", (16, 16), v)) for k, v in {"core": (255, 250, 225, 255), "mid": (255, 190, 90, 255), "rim": (255, 110, 60, 255)}.items()}
    T = {"a": c["core"], "b": c["mid"], "c": c["rim"]}
    core = [box((0, 0, 0), (16, 16, 16), "#a", glow=True)]
    rim = [box((4, 4, 4), (12, 12, 12), "#b", glow=True), box((1, 6, 6), (15, 10, 10), "#c", glow=True), box((6, 1, 6), (10, 15, 10), "#c", glow=True), box((6, 6, 1), (10, 10, 15), "#c", glow=True)]
    put_json(f"assets/{NS}/blockstates/plasma.json", {"variants": {"ring=0": {"model": put_model("plasma_core", T, core)}, "ring=1": {"model": put_model("plasma_rim", T, rim)}}})


def read_states(paths):
    want = {}
    for p in paths:
        for line in Path(p).read_text(encoding="utf-8").splitlines():
            line = line.split("#")[0].strip()
            if not line.startswith(NS + ":"): continue
            name, _, props = line[len(NS) + 1:].partition("[")
            want.setdefault(name, []).append(dict(kv.split("=") for kv in props.rstrip("]").split(",") if kv))
    return want


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--状态表", action="append", required=True)
    ap.add_argument("--jar", action="append", default=[], help="取贴图、模型的 jar，可以逗号隔开写几个")
    ap.add_argument("--出", required=True)
    ap.add_argument("--取自", help="写这个包的贴图、模型取自哪些 jar（JSON 数组，给 关键帧方块.py --自制包）")
    a = ap.parse_args()
    want = read_states(a.状态表)
    jars = Jars([p for v in a.jar for p in v.split(",") if p])
    make_screens(jars)
    make_monitors(jars)
    make_ae_cables(want)
    make_drive(jars, want)
    make_formed(want)
    make_quantum_bridge(want)
    make_glass(want)
    make_window(want)
    make_skull(jars, want)
    make_small_skulls(jars, want)
    make_mek(want)
    make_pipez(want)
    make_energy_cube(jars, want)
    make_woodsets(jars, want)
    make_litter(jars, want)
    make_shrine(jars, want)
    make_plasma(want)
    missing = [n for n in want if f"assets/{NS}/blockstates/{n}.json" not in files]
    if missing: sys.exit(f"状态表里这些 {NS} 方块没有写画法：{'、'.join(sorted(missing))}")
    out = Path(getattr(a, "出"))
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for path in sorted(files): z.writestr(zipfile.ZipInfo(path, (1980, 1, 1, 0, 0, 0)), files[path])   # 时间写死：同样的输入出同样的字节
    if a.取自: Path(a.取自).write_text(json.dumps([jars.paths[i] for i in sorted(jars.used)], ensure_ascii=False), encoding="utf-8")
    print(f"{len(want)} 种方块、{len(files)} 个文件 → {out}", file=sys.stderr)


if __name__ == "__main__":
    main()
