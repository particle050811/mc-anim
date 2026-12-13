"""神匠锻铸之砧的追加工具。按模型逐层复制纹理，逐游戏刻展开原件的动画。
ProjectE 两张 4 位调色板图需转 8 位 RGBA，原本就是 RGBA 的文件直接复制。
"""
import hashlib
import io
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile

from PIL import Image


def timeline(jar: ZipFile, entry: str, count: int) -> list[int]:
    if entry not in jar.namelist():
        if count != 1:
            raise ValueError(f"{entry} 缺少动画定义")
        return [0]
    # 无尽贪婪、砧板剑的帧数组末尾有逗号。只去掉这个多余的逗号。
    spec = json.loads(re.sub(r",\s*\]", "]", jar.read(entry).decode("utf-8-sig")))["animation"]
    if spec.get("interpolate") or "width" in spec or "height" in spec:
        raise ValueError(f"{entry} 已不再是本片使用的逐帧方图")
    ticks = []
    default = spec.get("frametime", 1)
    for item in spec.get("frames") or range(count):
        index = item if isinstance(item, int) else item["index"]
        duration = default if isinstance(item, int) else item.get("time", default)
        if not 0 <= index < count or duration < 1:
            raise ValueError(f"{entry} 的帧越界或时长错误")
        ticks.extend([index] * duration)
    return ticks


def export(jar: ZipFile, texture: str, label: str, sources: dict) -> dict:
    namespace, sprite = texture.split(":")
    entry = f"assets/{namespace}/textures/{sprite}.png"
    raw = jar.read(entry)
    output = Path("src", label + ".png")
    with Image.open(io.BytesIO(raw)) as image:
        size, height = image.size
        if height % size:
            raise ValueError(f"{entry} 不是正方形帧的竖条")
        pixels = image.convert("RGBA")
        if image.mode == "RGBA" and raw[24:26] == bytes([8, 6]):
            output.write_bytes(raw)
        else:
            pixels.save(output)
        with Image.open(output) as check:
            if check.mode != "RGBA" or check.size != image.size or check.tobytes() != pixels.tobytes():
                raise ValueError(f"{entry} 转码后像素不一致")
    ticks = timeline(jar, entry + ".mcmeta", height // size)
    sources[output.as_posix()] = [jar.filename]
    return {"sprite": entry, "sha1": hashlib.sha1(raw).hexdigest(), "size": size, "ticks": ticks}


def last_sword(file: str, sources: dict) -> dict:
    # 1.7.10 通过代码选图。DragonSword 把 sword1 交给 Rank: AWESOME，普通十阶共用 sword。
    # 原包只有英文语言表。中文随用户 12 月 13 日指定名称，原文留在来源记录。
    with ZipFile(file) as jar:
        names = jar.read("assets/dna948/lang/en_US.lang").decode("utf-8-sig").splitlines()
        if "item.dragonSwordAwesome.name=REALLY The Last Sword You Will Ever Need" not in names:
            raise ValueError("最终之剑的最高阶名称与原包不符")
        layer = export(jar, "dna948:items/sword1", "最终之剑", sources)
        if layer["size"] != 32 or layer["ticks"] != [0] or layer["sha1"] != "33a7c6d2f4423fcbcc556647d37773e3b056a76c":
            raise ValueError("最终之剑没有匹配到原版最高阶图标")
        return {"name": "最终之剑", "layers": [layer]}


def main(avaritia: str, projecte: str, loli: str, manaita: str, sword: str, provenance: str):
    # 选普通镐和铲。无尽剑的模型有两个图层，各自使用自己的 .mcmeta。
    records = [
        (avaritia, "avaritia", "infinityPickaxe", "avaritia:infinity_pickaxe", "infinity_pickaxe", "pickaxe"),
        (avaritia, "avaritia", "infinitySword", "avaritia:infinity_sword", "type", "infinity_sword"),
        (avaritia, "avaritia", "infinityShovel", "avaritia:infinity_shovel", "infinity_shovel", "shovel"),
        (avaritia, "avaritia", "infinityAxe", "avaritia:infinity_axe", "type", "infinity_axe"),
        (avaritia, "avaritia", "infinityHoe", "avaritia:infinity_hoe", "type", "infinity_hoe"),
        (projecte, "projecte", "redKatar", "pe_rm_katar", "", "item.pe_rm_katar"),
        (projecte, "projecte", "redMorningStar", "pe_rm_morning_star", "", "item.pe_rm_morning_star"),
        (loli, "lolipickaxe", "loliPickaxe", "loliPickaxe", "", "loli_pickaxe"),
        (manaita, "manaita_plus", "manaitaSword", "manaita_sword", "", "manaita_sword"),
    ]
    Path("src").mkdir(exist_ok=True)
    sources, tools = {}, {}
    for file, namespace, key, lang_id, variant, model_id in records:
        with ZipFile(file) as jar:
            base = f"assets/{namespace}"
            lang = "zh_CN" if variant else "zh_cn"
            text = jar.read(f"{base}/lang/{lang}.lang").decode("utf-8-sig")
            names = dict(line.split("=", 1) for line in text.splitlines() if line.startswith("item.") and "=" in line)
            name = re.sub("§.", "", names[f"item.{lang_id}.name"]).strip()
            if variant:
                model = json.loads(jar.read(f"{base}/cc_blockstates/tools.json"))["variants"][variant][model_id]
            else:
                model = json.loads(jar.read(f"{base}/models/item/{model_id}.json"))
            layers = []
            textures = model["textures"]
            if len(textures) != (2 if key == "infinitySword" else 1):
                raise ValueError(f"{name} 图层数和原件不符")
            for i in range(len(textures)):
                texture = textures[f"layer{i}"]
                if ":" not in texture:
                    texture = f"{namespace}:{texture}"
                layers.append(export(jar, texture, name if i == 0 else name + "星光", sources))
            tools[key] = {"name": name, "layers": layers}
    tools["lastSword"] = last_sword(sword, sources)
    table = Path("src/追加工具帧序.json")
    table.write_text(json.dumps(tools, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    sources[table.as_posix()] = [avaritia, projecte, loli, manaita, sword]
    report = Path(provenance)
    report.parent.mkdir(parents=True, exist_ok=True)
    report.write_text(json.dumps(sources, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"工具 {len(tools)} 件，原图层 {len(sources)-1} 张，逐刻帧序 1 份")


if __name__ == "__main__":
    main(*sys.argv[1:])
