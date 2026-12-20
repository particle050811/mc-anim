"""Hipparcos 亮星的 J2000.0 方向。Credit: ESA，ESA SP-1200，CC BY-NC 3.0 IGO。
https://www.cosmos.esa.int/web/hipparcos/catalogues
https://creativecommons.org/licenses/by-nc/3.0/igo/
仅下载数值列，筛选完整记录，按自行推进到 J2000.0，按 Johnson V 视星等排序。
"""

import argparse
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import urllib.parse
import urllib.request

TAP = "https://gea.esac.esa.int/tap-server/tap/sync"
QUERY = "SELECT hip, ra, de, pmra, pmde, vmag, b_v, btmag, vtmag FROM public.hipparcos WHERE vmag < 6.5 ORDER BY hip"
URL = TAP + "?" + urllib.parse.urlencode(dict(REQUEST="doQuery", LANG="ADQL", FORMAT="csv", QUERY=QUERY))
INPUT_HASH = "6a562d1a85dfa781cc3075ac6f7dff59b365a1f81ec97bc8e3fdc527bca7ad18"
EPOCH_DELTA = 2000.0 - 1991.25
SKIP = {26220, 31067, 32609, 55203, 67261, 78727, 115125}


def j2000(ra, dec, pm_ra_cos_dec, pm_dec):
    """H12 已包含 cos(dec)。在球面东、北两方向加位移，避开赤经在极点的奇异值。"""
    a, d = math.radians(ra), math.radians(dec)
    u, v = [math.radians(p * EPOCH_DELTA / 3_600_000) for p in (pm_ra_cos_dec, pm_dec)]
    x = math.cos(a) * (math.cos(d) - v * math.sin(d)) - u * math.sin(a)
    y = math.sin(a) * (math.cos(d) - v * math.sin(d)) + u * math.cos(a)
    z = math.sin(d) + v * math.cos(d)
    return (round(math.degrees(math.atan2(y, x)) % 360, 8) % 360, round(math.degrees(math.atan2(z, math.hypot(x, y))), 8))


def convert(raw):
    records = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    if len(records) != 8789 or len({int(r["hip"]) for r in records}) != len(records):
        raise ValueError("原始行数或 HIP 编号不符，请检查 TAP 返回是否完整")
    rows, missing = [], set()
    for record in records:
        hip = int(record["hip"])
        fields = [record[k] for k in ("ra", "de", "pmra", "pmde", "vmag", "b_v")]
        if not all(f.strip() for f in fields):
            missing.add(hip)
            continue
        ra, de, pm_ra, pm_de, mag, bv = map(float, fields)
        if not (0 <= ra < 360 and -90 <= de <= 90 and mag < 6.5 and all(math.isfinite(float(f)) for f in fields)):
            raise ValueError("异常值 HIP " + str(hip))
        rows.append([hip, *j2000(ra, de, pm_ra, pm_de), mag, bv])
    if missing != SKIP:
        raise ValueError("原表缺值名单已变动，需复核后更新")
    rows.sort(key=lambda r: (r[3], r[0]))
    return rows


def main():
    parser = argparse.ArgumentParser(description="导出 Hipparcos 星等小于 6.5 的完整数值行")
    parser.add_argument("out", type=Path, help="输出目录")
    parser.add_argument("--source", type=Path, help="读已保存的 ESA CSV，省略时从官方 TAP 获取")
    args = parser.parse_args()
    if args.source:
        raw = args.source.read_bytes()
    else:
        with urllib.request.urlopen(URL, timeout=120) as stream:
            raw = stream.read()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != INPUT_HASH:
        raise ValueError("原表 SHA-256 与本次测量不同，请核对发布版和序列化格式 " + digest)
    rows = convert(raw)
    args.out.mkdir(parents=True, exist_ok=True)
    text = "[" + ",\n".join(json.dumps(row, separators=(",", ":"), allow_nan=False) for row in rows) + "]\n"
    (args.out / "亮星.json").write_bytes(text.encode("ascii"))
    with (args.out / "亮星.csv").open("w", newline="", encoding="ascii") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(("hip", "ra_deg", "dec_deg", "vmag", "b_v"))
        writer.writerows(rows)
    print("输出", len(rows), "条，JSON SHA-256", hashlib.sha256(text.encode("ascii")).hexdigest())


if __name__ == "__main__":
    main()
