"""从匠魂 2.13.0.183 的 Forge 1.12 方块状态、模型和流体帧序导出工坊构件。
模型沿用项目 ResourcePack.quads 的方块中心坐标约定。构件正面统一朝南，龙头的
facing 在原包里指连接侧，取 north 才能从北墙向南流。原版依赖取官方经典材质包。
"""
import copy
import hashlib
import io
import json
import re
import sys
import zipfile
from pathlib import Path

from PIL import Image
from 资源包 import ResourcePack, rid, when_ok
from 关键帧方块 import uvlock_uv, uvs_by_face


class WorkshopPack(ResourcePack):
    def __init__(self, jar, vanilla, index):
        super().__init__([jar, vanilla])
        info = json.loads(index.read_bytes())["objects"]["minecraft/resourcepacks/programmer_art.zip"]
        h = info["hash"]
        data = (index.parent.parent / "objects" / h[:2] / h).read_bytes()
        if hashlib.sha1(data).hexdigest() != h:
            raise ValueError("经典材质包与资源索引不符")
        self.classic = zipfile.ZipFile(io.BytesIO(data))
        self.classic_hash = h

    def read(self, path):
        prefix = "assets/minecraft/textures/blocks/"
        if path.startswith(prefix):
            name = {"planks_oak.png": "oak_planks.png", "log_oak.png": "oak_log.png",
                    "iron_block.png": "iron_block.png"}[path.removeprefix(prefix)]
            return self.classic.read(f"assets/minecraft/textures/block/{name}")
        return super().read(path)

    def state(self, block):
        raw = self.read(f"assets/tconstruct/blockstates/{block}.json").decode("utf-8")
        # smeltery_io 里有 # 行注释，rack 里有行尾 // 注释。
        return json.loads(re.sub(r"(?m)^\s*#.*$|//[^\n]*", "", raw))

    def variant_parts(self, block, props):
        spec = self.state(block)
        if "multipart" in spec:
            return [entry["apply"] for entry in spec["multipart"] if when_ok(entry["when"], props)]
        variants = spec["variants"]
        options = [spec.get("defaults", {})]
        if not props:
            options.append(variants["normal"])
        for key, value in props.items():
            direct = f"{key}={value}"
            options.append(variants[direct] if direct in variants else variants[key][value])
        merged, textures = {}, {}
        for option in options:
            merged.update(option)
            textures.update(option.get("textures", {}))
        merged["textures"] = textures
        return [merged]

    def component(self, option, yaw=0):
        ns, path = rid(option["model"]).split(":")
        key = f"{ns}:block/{path}"
        data = copy.deepcopy(self.model(key))
        if not data["elements"]:
            raise ValueError(f"缺少原模型 {key}")
        data["textures"].update(option.get("textures", {}))
        ry = (yaw + option.get("y", 0) // 90) % 4
        count = 0
        for element in data["elements"]:
            for direction, face in element["faces"].items():
                count += 1
                ref = self.resolve(face["texture"], data["textures"])
                if not ref or self.texture(ref) is None:
                    raise ValueError(f"{key} 无法解析 {face['texture']} → {ref}")
                if ry and option.get("uvlock"):
                    uv = face.get("uv", uvs_by_face(direction, element["from"], element["to"]))
                    face["uv"], face["rotation"] = uvlock_uv(uv, face.get("rotation", 0), direction, 0, ry)
        quads = self.quads(data, 0, ry)
        if len(quads) != count:
            raise ValueError(f"{key} 缺面，原件 {count}，导出 {len(quads)}")
        return key, ry, quads


def recipes():
    for name, block in (("controller", "smeltery_controller"), ("furnace", "seared_furnace_controller")):
        for on in (True, False):
            yield name if on else name+"Off", block, {"facing":"south", "active":str(on).lower()}, 0
    yield "drain", "smeltery_io", {"type":"drain", "facing":"south"}, 0
    yield "faucet", "faucet", {"facing":"north"}, 0
    yield "faucetTop", "faucet", {"facing":"up"}, 0
    yield "castingTable", "casting", {"type":"table"}, 0
    yield "castingBasin", "casting", {"type":"basin"}, 0
    for kind in ("tank", "gauge", "window"):
        yield kind, "seared_tank", {"type":kind, "has_knob":"false"}, 0
    for kind in ("stone", "cobble", "paver", "brick", "brick_cracked", "brick_fancy",
                 "brick_square", "brick_triangle", "brick_small", "road", "tile", "creeper"):
        name = re.sub(r"_(.)", lambda m: m[1].upper(), kind)
        yield name, "seared", {"type":kind}, 0
    yield "toolforge", "toolforge", {}, 0
    for kind in ("toolstation","partbuilder","stenciltable","craftingstation","patternchest","partchest"):
        yield kind, "tooltables", {"type":kind}, 2 if kind.endswith("chest") else 0
    # rack_side 的木轨占 z=12..16，壁架贴北墙需要转半圈。
    yield "rack", "rack", {"facing":"north","drying":"false"}, 2
    yield "rackUp", "rack", {"facing":"up_z","drying":"false"}, 0
    yield "rackDown", "rack", {"facing":"down_z","drying":"false"}, 0
    for name, start, end, down in (
        ("channel", "north", "south", False), ("channelStart", None, "south", False),
        ("channelEnd", "north", None, False), ("channelDown", "north", None, True),
        ("channelCorner", "west", "south", False), ("channelCornerMirror", "east", "south", False),
    ):
        state = {d:"none" for d in ("north", "east", "south", "west")}
        if start:
            state[start] = "in"
        if end:
            state[end] = "out"
        state["down"] = str(down).lower()
        yield name, "channel", state, 0


def static_part(pack, block, props, yaw):
    quads, sources = [], []
    for option in pack.variant_parts(block, props):
        key, turn, faces = pack.component(option, yaw)
        quads.extend(faces)
        sources.append([key, turn * 90])
    if not quads:
        raise ValueError(f"空构件 {block} {props}")
    return {"方块": f"tconstruct:{block}", "状态":props, "模型":sources,
            "color":pack.textures[quads[0][0]]["avg"], "quads":quads}


def fluid_strip(pack, suffix, path):
    base = f"assets/tconstruct/textures/blocks/fluids/molten_metal{suffix}.png"
    img = Image.open(io.BytesIO(pack.read(base))).convert("RGBA")
    if img.height % img.width:
        raise ValueError(f"流体贴图无法按正方形拆帧 {base}")
    total = img.height // img.width
    meta = json.loads(pack.read(base+".mcmeta"))["animation"]
    frames = meta.get("frames", list(range(total)))
    if not all(isinstance(i, int) and 0 <= i < total for i in frames):
        raise ValueError(f"不支持的流体帧序 {base}")
    img.save(path)
    return {"frames":frames, "ticks":meta.get("frametime", 1)}


def export(jar, vanilla, index, output, source_file):
    output.mkdir(parents=True, exist_ok=True)
    pack = WorkshopPack(jar, vanilla, index)
    parts = {name:static_part(pack, block, props, yaw) for name,block,props,yaw in recipes()}
    model, atlas = output / "工坊构件.json", output / "工坊构件.png"
    still, flow = output / "熔融金属.png", output / "熔融金属流动.png"
    data = {"来源":[jar.name, vanilla.name, f"programmer_art.zip@{pack.classic_hash}"],
            "textures":pack.save_atlas(atlas), "parts":parts,
            "still":fluid_strip(pack,"",still), "flow":fluid_strip(pack,"_flow",flow)}
    model.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    sources = {model.as_posix():[str(jar),str(vanilla),str(index)], atlas.as_posix():[str(jar),str(index)],
               still.as_posix():[str(jar)], flow.as_posix():[str(jar)]}
    source_file.parent.mkdir(parents=True, exist_ok=True)
    source_file.write_text(json.dumps(sources, ensure_ascii=False), encoding="utf-8")
    print(f"匠魂工坊 {len(parts)} 件，{sum(len(p['quads']) for p in parts.values())} 面，"
          f"图集 {len(pack.textures)} 张，另有静止与流动金属帧序。")


if __name__ == "__main__":
    if len(sys.argv) != 6:
        raise SystemExit("用法：匠魂工坊.py 匠魂包 原版客户端 资源索引 输出目录 产物来源文件")
    export(*map(Path, sys.argv[1:]))
