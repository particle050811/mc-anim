"""从用户本机 Noita 的 data.wak、翻译和简中字库取四界篇用到的界面切片。
游戏原件和含像素的产物都留在本机，仓库只存提取步骤、资产登记与校验值。
ui <data.wak> <common.csv> <输出前缀>
font <zh-cn.xml> <字表.bin> <字图.png> <common.csv> <文案.txt> <输出前缀>
"""
import csv
import io
import json
import re
import struct
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image

# 先是法杖八行和始终施放，再取法术提示栏。图标一列 7×7，自上而下无间隔。
ICONS = {
    "shuffle": "gun_shuffle", "spells": "gun_actions_per_round",
    "delay": "fire_rate_wait", "recharge": "gun_reload_time",
    "mana": "mana_max", "gain": "mana_charge_speed",
    "capacity": "gun_capacity", "spread": "spread_degrees",
    "always": "gun_permanent_actions", "type": "action_type",
    "drain": "mana_drain", "damage": "damage_slice",
    "radius": "explosion_radius", "bounces": "bounces",
    "knockback": "knockback", "speed": "speed_multiplier",
}
KEYS = (
    "menu_no", "action_arrow", "actiondesc_arrow", "inventory_shuffle",
    "inventory_actionspercast", "inventory_castdelay", "inventory_rechargetime",
    "inventory_manamax", "inventory_manachargespeed", "inventory_capacity", "inventory_spread",
    "inventory_alwayscasts", "inventory_actiontype", "inventory_actiontype_projectile",
    "inventory_manadrain", "inventory_dmg_slice", "inventory_explosion_radius",
    "inventory_mod_castdelay", "inventory_mod_bounces", "inventory_mod_spread",
    "inventory_mod_knockback", "inventory_seconds", "inventory_degrees", "inventory_speed",
)


def labels(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream)
        col = next(reader).index("zh-cn")
        rows = {row[0]: row[col] for row in reader if row and row[0] in KEYS}
    return {key: rows[key] for key in KEYS}


def wak_index(stream):
    # WAK 文件表按小端保存绝对位置、长度和按字节计的文件名长度。只取所需记录，不落全包。
    magic, count, start, _ = struct.unpack("<4I", stream.read(16))
    if magic != 0:
        raise ValueError("无法识别的 WAK 头")
    out = {}
    for _ in range(count):
        offset, size, n = struct.unpack("<3I", stream.read(12))
        out[stream.read(n).decode("utf-8")] = offset, size
    if stream.tell() != start:
        raise ValueError("WAK 文件表长度错误")
    return out


def write(prefix, atlas, data):
    prefix.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(prefix.with_suffix(".png"))
    prefix.with_suffix(".json").write_bytes(
        (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    )


def export_ui(wak, translations, prefix):
    atlas = Image.new("RGBA", (128, 128))
    rects = {}
    with wak.open("rb") as stream:
        records = wak_index(stream)

        def read(name):
            offset, size = records["data/" + name]
            stream.seek(offset)
            return stream.read(size)

        def put(key, name, x, y, width, height):
            # 部分原图是带 tRNS 的 RGB，直接把黑色当作不透明色会出现黑边。
            image = Image.open(io.BytesIO(read(name))).convert("RGBA")
            if image.size != (width, height):
                raise ValueError(f"{name} 与原版尺寸不符")
            atlas.paste(image, (x, y))
            rects[key] = [x, y, width, height]

        for row, (key, suffix) in enumerate(ICONS.items()):
            put(key, "ui_gfx/inventory/icon_" + suffix + ".png", 0, row * 7, 7, 7)
        put("frame", "ui_gfx/inventory/info_box.png", 8, 0, 100, 45)
        put("small", "ui_gfx/inventory/inventory_box.png", 8, 48, 16, 16)
        put("slot", "ui_gfx/inventory/full_inventory_box.png", 28, 48, 20, 20)
        put("focus", "ui_gfx/inventory/full_inventory_box_highlight.png", 48, 48, 20, 20)
        put("projectile", "ui_gfx/inventory/item_bg_projectile.png", 68, 48, 20, 20)
        put("arrow", "ui_gfx/gun_actions/arrow.png", 88, 48, 16, 16)
        put("sprite", "projectiles_gfx/arrow.png", 108, 48, 9, 5)

        # 仅解析 ARROW 表项与 XML 的字段，跳过 Lua 已注释的旧伤害和次数。
        source = read("scripts/gun/gun_actions.lua").decode("utf-8-sig")
        source = re.sub(r"--[^\r\n]*", "", source)
        action = re.search(r'\bid\s*=\s*"ARROW"\s*,(.*?)\bend\s*,?', source, re.S)
        if not action:
            raise ValueError("未找到 ARROW")
        block = action[1]
        if not re.search(r"\btype\s*=\s*ACTION_TYPE_PROJECTILE", block):
            raise ValueError("ARROW 施放类型变化")
        projectile = ET.fromstring(read("entities/projectiles/deck/arrow.xml"))
        shot = projectile.find("ProjectileComponent")
        velocity = projectile.find("Base/VelocityComponent")

        def value(key):
            token = re.search(rf"\b{key}\s*=\s*(?:c\.{key}\s*)?([+-]?\s*[\d.]+)", block)
            if not token:
                raise ValueError(f"ARROW 缺少 {key}")
            return int(float(token[1].replace(" ", "")))

        arrow = {
            "mana": value("mana"), "frames": value("fire_rate_wait"), "spread": value("spread_degrees"),
            "knockback": value("recoil_knockback"), "bounces": int(shot.get("bounces_left")),
            "slice": float(shot.find("damage_by_type").get("slice")),
            "radius": int(shot.find("config_explosion").get("explosion_radius")),
            "speed": [int(shot.get("speed_min")), int(shot.get("speed_max"))],
            "lifetime": int(shot.get("lifetime")), "variation": int(shot.get("lifetime_randomness")),
            "gravity": int(velocity.get("gravity_y")),
        }
    write(prefix, atlas, {"rects": rects, "labels": labels(translations), "arrow": arrow})
    print(f"原件图标 {len(ICONS)} 个，图集 {atlas.size}，箭矢 {arrow}")


def export_font(language, binary, bitmap, translations, text, prefix):
    # 简中配置默认项和物品栏标题均选 48 号。每条索引的最后三个值为左偏移、基线偏移和步进。
    lang = ET.parse(language).getroot()
    for key in ("font_default", "font_inventory_title"):
        if Path(lang.get(key)).name != binary.name:
            raise ValueError(f"简中游戏配置的 {key} 与输入字库不符")
    buf = binary.read_bytes()
    version, n = struct.unpack_from(">II", buf)
    size, _, _, count = struct.unpack_from(">fffI", buf, 8+n)
    if version != 1 or Path(buf[8:8+n].decode()).name != bitmap.name or len(buf) != 24+n+count*32:
        raise ValueError("无法识别的 Noita 字库")
    table = {chr(code): metrics for code, *metrics in struct.iter_unpack(">I7f", buf[24+n:])}
    chars = set(text.read_text(encoding="utf-8-sig") + "".join(labels(translations).values()))
    chars.update(" 0123456789.-+/°∞")
    chars.difference_update("\n\r\t")
    missing = sorted(chars - table.keys())
    if missing:
        raise ValueError("简中字库不含 " + "".join(missing))
    source = Image.open(bitmap)
    if source.mode != "L":
        raise ValueError("字图需要单通道覆盖率")
    rows, x, y, high = {}, 1, 1, 0
    patches = []
    width = 1024
    for ch in sorted(chars):
        sx, sy, w, h, left, top, advance = table[ch]
        sx, sy, w, h = map(int, (sx, sy, w, h))
        if x+w+1 > width:
            x, y, high = 1, y+high+2, 0
        if w and h:
            patches.append((source.crop((sx, sy, sx+w, sy+h)), x, y))
        rows[ch] = [x, y, w, h, left, top, advance]
        x += w+2
        high = max(high, h)
    atlas = Image.new("L", (width, y+high+1))
    for glyph, x, y in patches:
        atlas.paste(glyph, (x, y))
    rgba = Image.new("RGBA", atlas.size, (255, 255, 255, 0))
    rgba.putalpha(atlas)
    write(prefix, rgba, {"sourceSize":size, "em":table["箭"][6], "baseline":-table["箭"][5], "glyphs":rows})
    print(f"字表 {count} 字，取本片 {len(rows)} 字，图集 {atlas.size}")


if __name__ == "__main__":
    jobs = {"ui": export_ui, "font": export_font}
    jobs[sys.argv[1]](*(Path(arg) for arg in sys.argv[2:]))
