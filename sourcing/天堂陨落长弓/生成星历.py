"""仅使用 Python 标准库和系统 curl，串行访问 JPL Horizons，把原始读数保留在指定输出目录。"""

from pathlib import Path
import urllib.parse, hashlib, subprocess, csv, datetime as dt, sys, math, json

ROOT = Path(sys.argv[1])
ROOT.mkdir(parents=True, exist_ok=True)
BASE = "https://ssd.jpl.nasa.gov/api/horizons.api"
SUN = 10
MOON = 301
names = {10: "太阳", 301: "月球", 199: "水星", 299: "金星", 499: "火星", 599: "木星", 699: "土星", 799: "天王星", 899: "海王星"}
GC = (15 * (17 + 45 / 60 + 40.032863 / 3600), -(29 + 28.24260 / 3600))


def get(cmd, when, name):
    q = {
        "format": "text",
        "COMMAND": str(cmd),
        "OBJ_DATA": "NO",
        "MAKE_EPHEM": "YES",
        "EPHEM_TYPE": "OBSERVER",
        "CENTER": "500@399",
        "REF_SYSTEM": "ICRF",
        "CSV_FORMAT": "YES",
        "ANG_FORMAT": "DEG",
        "EXTRA_PREC": "YES",
        "RANGE_UNITS": "KM",
        "QUANTITIES": "1,9,13,20,23,24",
        "TIME_DIGITS": "SECONDS",
    }
    q["TLIST"] = when
    url = BASE + "?" + urllib.parse.urlencode({k: v if k == "format" else "'" + v + "'" for k, v in q.items()})
    path = ROOT / (name or "取样")
    path.mkdir(exist_ok=True)
    cache = path / f"{cmd}-{hashlib.sha256(url.encode()).hexdigest()[:12]}.txt"
    if not cache.exists():
        print("读取", cmd, name, flush=True)
        raw = subprocess.check_output(["curl", "--silent", "--show-error", "--fail-with-body", url]).decode()
        if "$$SOE" not in raw or "GEOCENTRIC" not in raw:
            raise ValueError(raw[:1200])
        cache.write_text(raw)
    else:
        raw = cache.read_text()
    dat = []
    for parts in csv.reader(raw.split("$$SOE")[1].split("$$EOE")[0].strip().splitlines()):
        vals = [x.strip() for x in parts]
        when = dt.datetime.strptime(vals[0].split(".")[0], "%Y-%b-%d %H:%M:%S" if vals[0].count(":") == 2 else "%Y-%b-%d %H:%M")
        parse = lambda p: None if p == "n.a." else float(p)
        ra, dec, mag, brt, dia, km, speed, elong = map(parse, vals[3:11])
        dat.append(dict(id=cmd, utc=when.isoformat() + "Z", ra=ra, dec=dec, mag=mag, arcsec=dia, km=km, elong=elong, side=vals[11], phase=parse(vals[12])))
    return dat, url


def vec(c):
    ra, dec = map(math.radians, c if isinstance(c, tuple) else (c["ra"], c["dec"]))
    return [math.cos(ra) * math.cos(dec), math.sin(ra) * math.cos(dec), math.sin(dec)]


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def sep(a, b):
    return math.degrees(math.acos(max(-1.0, min(1.0, dot(vec(a), vec(b))))))


date = dt.datetime(2077, 12, 16, 23, 46, 42)


def precise(instant=date, category="正式"):
    when = instant.strftime("%Y-%m-%d %H:%M:%S")
    result = {}
    urls = {}
    for target in [10, 301, 299, 699, 599, 199, 499, 799, 899]:
        data, url = get(target, when, category)
        assert data[0]["utc"] == instant.isoformat() + "Z"
        result[target] = data[0]
        urls[target] = url
        print(names[target], result[target], flush=True)
    return result, urls


def cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def unit(v):
    norm = math.sqrt(dot(v, v))
    return [a / norm for a in v]


def rotation(sun, moon):
    # 已确认的方月和遮日方向固定。由太阳和普通月亮两条射线决定天空绕光轴的转角。
    lon, lat = map(math.radians, (18.5, 5.25))
    m = [-math.sin(lon) * math.cos(lat), math.sin(lat), -math.cos(lon) * math.cos(lat)]
    s = [0, 0, -1]

    def basis(a, b):
        x = unit([v - dot(a, b) * u for u, v in zip(a, b)])
        return [x, cross(a, x), a]

    src = basis(vec(sun), vec(moon))
    dst = basis(s, m)
    mat = [[sum(dst[i][j] * src[i][k] for i in range(3)) for k in range(3)] for j in range(3)]
    assert abs(1 - dot(mat[0], cross(mat[1], mat[2]))) < 1e-12
    assert max(abs(dot(r, vec(sun)) - s[i]) for i, r in enumerate(mat)) < 1e-12
    return mat, m


def output(instant=date, folder="角距精表"):
    result, urls = precise(instant, folder)
    sun, moon = result[10], result[301]
    mat, vector = rotation(sun, moon)

    def local(p):
        return [dot(row, vec(p)) for row in mat]

    def normal(v):
        return [round(k, 12) for k in v]

    summary = dict(
        utc=sun["utc"],
        center="500@399",
        frame="ICRF",
        earthToSkyRows=mat,
        adoptedMoonDir=vector,
        adoptedMoonSunDeg=math.degrees(math.acos(-vector[2])),
        galacticCenter=dict(ra=GC[0], dec=GC[1], dir=local(GC), sunDeg=sep(GC, sun)),
        bodies=[],
    )
    table = []
    for cmd, p in result.items():
        d = local(p)
        p.update(
            label=names[cmd],
            solarDeg=0 if cmd == SUN else sep(p, sun),
            lunarDeg=0 if cmd == MOON else sep(p, moon),
            fixedLunarDeg=math.degrees(math.acos(min(1, max(-1, dot(d, vector))))),
            dir=normal(d),
            v=normal(vec(p)),
            fluxVsV0=10 ** (-0.4 * p["mag"]),
            source=urls[cmd],
        )
        summary["bodies"].append(p)
        table.append(
            [
                names[cmd],
                cmd,
                p["utc"],
                p["ra"],
                p["dec"],
                p["mag"],
                p["arcsec"],
                p["km"],
                round(p["solarDeg"], 7),
                p["elong"],
                round(p["lunarDeg"], 7),
                round(p["fixedLunarDeg"], 7),
                *p["dir"],
                urls[cmd],
            ]
        )
    with open(ROOT / "历表.tsv", "w") as f:
        w = csv.writer(f, delimiter="\t", lineterminator="\n")
        w.writerow(
            [
                "天体",
                "JPL ID",
                "UTC",
                "ICRF赤经度",
                "ICRF赤纬度",
                "V视星等",
                "视直径角秒",
                "视距公里",
                "ICRF距日度",
                "视距日度SOT",
                "ICRF距月度",
                "距已定普通月度",
                "轨道x",
                "轨道y",
                "轨道z",
                "Horizons查询",
            ]
        )
        w.writerows(table)
    (ROOT / "历表.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
    print("投影基底", mat, "月距角目标", summary["adoptedMoonSunDeg"], "银心", summary["galacticCenter"])
    return summary


if __name__ == "__main__":
    output()
