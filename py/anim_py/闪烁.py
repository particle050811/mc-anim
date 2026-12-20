"""闪烁检测（anim verify flicker 调用，pipeline/验收/闪烁命令.ts 排请求、换算段内帧、写报告）：逐像素找「前后两帧接近、中间一帧（或连着两帧）明显不同」的像素团。
请求 JSON（argv[1]）：video、start、end（全片帧，含）、fps、ffmpeg、ffprobe、hwaccel、out（结果 JSON 写到这里）、crops（{dir, top, prefix} 或 null）；
参数 width、thr、radius、maxPulse、minArea、globalFrac 不给就用 DEFAULTS。进度打在 stderr。
做法和默认阈值照搬古城三版复看用的 flicker.py（agent-context references/stress-rotation-comic/古城三版-1204交接/工具/flicker.py，12-03 写，一到五轮复看都用这组，
那边没记阈值怎么定的）：按亮度、缩到 960 宽（area 缩放压掉编码噪点），a = 第 t-1 帧，m = 第 t..t+L-1 帧（脉冲宽 L ≤ maxPulse），b = 第 t+L 帧；
DIS 光流把 a、b 各自拉到 m 上，分 = min(|m−a′|, |m−b′|)（各在 radius 邻域里取最小，容光流的亚像素误差）− |a′−b′|，m−a′、m−b′ 还要同号（比两边都亮或都暗）。
分 > thr 的像素膨胀两圈连成团，面积 < minArea 的丢掉；一帧里超过 globalFrac 的算「整帧」（闪白、一两帧的短镜、震屏）另列；前后几帧位置重叠的团并成一串。
镜头平移、人在跑被光流抵掉；比光流跟得上还快的细东西（粒子、箭、碎块）照样报，只是线索。
输入输出：不认 PNG 串（只认视频），局部图用 OpenCV 写、按原像素裁不放大（看细处用 anim still --tele，用户 11-15 定），段内帧由 TS 那边换算。
依赖 numpy、scipy、opencv-python-headless：不在项目锁里，由 uv run --with 钉版本临时装（同 材质包覆盖.py 的 Pillow），用 python -I 跑。
"""
from __future__ import annotations

import gzip
import hashlib
import json
import os
import platform
import subprocess
import sys
import time
import zlib
from collections import deque
from contextlib import suppress
from pathlib import Path

import cv2  # pyright: ignore[reportMissingImports]
import numpy as np  # pyright: ignore[reportMissingImports]
from scipy import __version__ as scipy_version, ndimage  # pyright: ignore[reportMissingImports]

LUMA = np.array([0.299, 0.587, 0.114], dtype=np.float32)

DEFAULTS = {'width': 960, 'thr': 16.0, 'radius': 1, 'maxPulse': 2, 'minArea': 8, 'globalFrac': 0.15}


# ---------- 帧源 ----------
# 按全片帧号取帧：先粗寻到前两秒（-copyts 留原时间戳），再按时间戳选 [start, end]。只用 -ss 精确寻帧不行：
# 不加 -fps_mode passthrough 时 ffmpeg 按恒定帧率补帧，第一帧会重复一次，之后的帧号全差一（flicker.py 12-03 量过）
def frame_range_args(start, fps):
    return ['-ss', f'{max(0.0, (start - 120) / fps):.6f}', '-copyts']


def frame_select(start, end, fps):
    return f"select='between(t,{(start - 0.5) / fps:.6f},{(end + 0.5) / fps:.6f})'"


def probe_size(ffprobe, path):
    out = subprocess.run([ffprobe, '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path], capture_output=True, text=True, check=True)
    w, h = out.stdout.strip().split(',')[:2]
    return int(w), int(h)


def video_frames(req, meta):
    """全片帧 start..end（含）缩到 width 宽，逐帧给 (帧号, 亮度 HxW float32)；meta 填原尺寸和分析尺寸"""
    start, end, fps, w = req['start'], req['end'], req['fps'], req['width']
    vw, vh = probe_size(req['ffprobe'], req['video'])
    h = int(round(vh * w / vw / 2)) * 2
    meta.update({'src_w': vw, 'src_h': vh, 'w': w, 'h': h})
    n = end - start + 1
    # flicker.py 在 Mac 上用 videotoolbox 硬解（h264 解码逐位确定，和软解出的帧一样）
    hw = ['-hwaccel', 'videotoolbox'] if req.get('hwaccel') else []
    cmd = [req['ffmpeg'], '-v', 'error', '-nostdin', *hw, *frame_range_args(start, fps), '-i', req['video'], '-map', '0:v:0',
           '-vf', f'{frame_select(start, end, fps)},scale={w}:{h}:flags=area', '-fps_mode', 'passthrough', '-frames:v', str(n), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    assert proc.stdout is not None
    size = w * h * 3
    try:
        for i in range(n):
            buf = proc.stdout.read(size)
            if len(buf) < size:
                break
            rgb = np.frombuffer(buf, dtype=np.uint8).reshape(h, w, 3)
            yield start + i, rgb.astype(np.float32) @ LUMA
    finally:
        proc.stdout.close()
        proc.wait()


# ---------- 核心（照 flicker.py 原样） ----------
_dis = None
_grid = None


def flow(src_u8, dst_u8):
    """DIS 光流：src(p) ≈ dst(p + f(p))"""
    global _dis
    if _dis is None:
        _dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    return _dis.calc(src_u8, dst_u8, None)


def grid(shape):
    global _grid
    if _grid is None or _grid[0].shape != shape:
        ys, xs = np.mgrid[0:shape[0], 0:shape[1]].astype(np.float32)
        _grid = (xs, ys)
    return _grid


def warp(img, f):
    """把 img 按 f 拉到 f 的起点坐标上：out(p) = img(p + f(p))"""
    xs, ys = grid(img.shape[:2])
    return cv2.remap(img, xs + f[..., 0], ys + f[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def compose(f1, f2):
    """先走 f1 再走 f2：p → p + f1(p) → 再加 f2(p + f1(p))"""
    return f1 + warp(f2, f1)


def nbr_min(x, r):
    """每个像素 r 邻域里的最小值（容光流的亚像素误差）"""
    # 矩形灰度腐蚀即邻域最小值。延拓方式与原 minimum_filter(nearest) 保持一致。
    return cv2.erode(x, np.ones((2 * r + 1, 2 * r + 1), np.uint8), borderType=cv2.BORDER_REPLICATE) if r > 0 else x


# 只留每个窗口的事件，不存图和光流。约可容纳 100 秒 60 帧的两种脉冲，内存和草稿都不随改版次数增长。
WINDOW_LIMIT = 12000
CACHE_LIMIT = 12 * 1024 * 1024


class WindowCache:
    def __init__(self, path, params):
        self.path = Path(path)
        self.hits = self.count = 0
        self.windows = {}
        settings = [params, cv2.__version__, np.__version__, scipy_version, sys.platform, platform.machine()]
        self.key = hashlib.sha256(Path(__file__).read_bytes() + json.dumps(settings, sort_keys=True).encode()).hexdigest()
        try:
            with gzip.open(self.path, 'rb') as f:
                content = f.read(CACHE_LIMIT + 1)
            if len(content) <= CACHE_LIMIT:
                old = json.loads(content)
                if old.get('key') == self.key and isinstance(old.get('windows'), dict) and len(old['windows']) <= WINDOW_LIMIT:
                    self.windows = old['windows']
        except (OSError, EOFError, ValueError, AttributeError, zlib.error):
            pass  # 草稿可能已清理或写到一半，本轮按未命中处理

    def save(self):
        tmp = self.path.with_suffix(f'.{os.getpid()}.tmp')
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            # 大量粒子会报出成千上万的小团。优先保留最近使用的窗口，避免把整场事件再序列化几份才发现超限。
            prefix = b'{"key":"' + self.key.encode() + b'","windows":{'
            size = len(prefix) + 2
            parts = deque()
            for key, value in reversed(self.windows.items()):
                item = json.dumps({key: value}, ensure_ascii=False, separators=(',', ':')).encode()[1:-1]
                size += len(item) + 1
                if size > CACHE_LIMIT:
                    break
                parts.appendleft(item)
            tmp.write_bytes(gzip.compress(prefix + b','.join(parts) + b'}}', compresslevel=1))
            tmp.replace(self.path)
        except OSError as error:
            print(f'本次未保存闪烁窗口：{error}', file=sys.stderr)
        finally:
            with suppress(OSError):
                tmp.unlink(missing_ok=True)

    def lookup(self, win, ia, ib):
        self.count += 1
        key = hashlib.sha256(b''.join(win[k][5] for k in range(ia, ib + 1))).hexdigest()
        hit = self.windows.pop(key, None)
        if hit is None:
            if len(self.windows) >= WINDOW_LIMIT:
                self.windows.pop(next(iter(self.windows)))
            return key, None
        self.hits += 1
        self.windows[key] = hit
        # 片头、段长或取样范围改变后，相同内容可能出现在新时间。只复用局部事件，重新分组、定位和出局部图。
        frame = win[ia + 1][0]
        return key, [[{**event, 'frame': frame} for event in rows] for rows in hit]


def detect(frames, thr, r, max_pulse, min_area, global_frac, on_frame=None, cache=None):
    """三帧查单帧脉冲，四帧查双帧。任意一帧改变都会重算所有涉及它的窗口，包括跨段边界。"""
    win = deque(maxlen=max_pulse + 2)
    events, globals_ = [], []
    cross = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3))
    adjacency = np.ones((3, 3), np.uint8)
    for fno, lum in frames:
        if on_frame:
            on_frame(fno)
        if win and fno != win[-1][0] + 1:
            win.clear()
        # 哈希用完整浮点亮度和尺寸，光流用的 u8 有取整，不能用来辨认亮度差。
        digest = None
        if cache:
            digest = hashlib.sha256(str((lum.shape, lum.dtype)).encode())
            digest.update(np.ascontiguousarray(lum))
        win.append([fno, lum, None, None, None, digest.digest() if digest else None])
        for length in range(1, min(max_pulse, len(win) - 2) + 1):
            ia, ib = len(win) - length - 2, len(win) - 1
            key, result = cache.lookup(win, ia, ib) if cache else (None, None)
            if result is None:
                # 相邻两帧的光流延迟到第一次遇到未命中窗口再算，同一轮内相邻窗口共享。
                for j in range(ia, ib + 1):
                    if win[j][2] is None:
                        win[j][2] = np.clip(win[j][1], 0, 255).astype(np.uint8)
                    if j > ia and win[j][3] is None:
                        win[j - 1][4] = flow(win[j - 1][2], win[j][2])
                        win[j][3] = flow(win[j][2], win[j - 1][2])
                result = detect_window(win, ia, ib, thr, r, min_area, global_frac, cross, adjacency)
                if cache:
                    cache.windows[key] = result
            events.extend(result[0])
            globals_.extend(result[1])
    return events, globals_


def detect_window(win, ia, ib, thr, r, min_area, global_frac, cross, adjacency):
    events, globals_ = [], []
    t = win[ia + 1][0]
    L = ib - ia - 1
    n_total = win[ia][1].size
    a, b = win[ia][1], win[ib][1]
    score = None
    sign0 = None
    for k in range(ia + 1, ib):
        m = win[k][1]
        fa = win[k][3]
        for j in range(k - 1, ia, -1):
            fa = compose(fa, win[j][3])
        fb = win[k][4]
        for j in range(k + 1, ib):
            fb = compose(fb, win[j][4])
        aw, bw = warp(a, fa), warp(b, fb)
        da, db = m - aw, m - bw
        dev = np.minimum(nbr_min(np.abs(da), r), nbr_min(np.abs(db), r))
        s = dev - np.abs(aw - bw)
        s[np.sign(da) != np.sign(db)] = 0
        score = s if score is None else np.minimum(score, s)
        if sign0 is None:
            sign0 = np.sign(da)
    assert score is not None and sign0 is not None
    mask = score > thr
    cnt = int(mask.sum())
    if cnt == 0:
        return [], []
    if cnt > global_frac * n_total:
        globals_.append({'frame': t, 'pulse': L, 'frac': round(cnt / n_total, 3), 'mean': round(float(score[mask].mean()), 1), 'polarity': '亮' if sign0[mask].mean() > 0 else '暗'})
        return [], globals_
    # 膨胀仍是十字两次，保留 scipy 行优先编号和边界框顺序，分数只统计膨胀前命中的像素。
    expanded = cv2.dilate(mask.view(np.uint8), cross, iterations=2)
    lab, n = ndimage.label(expanded, structure=adjacency)
    labels = lab[mask]
    values = score[mask]
    areas = np.bincount(labels, minlength=n + 1)[1:]
    means = np.bincount(labels, values, minlength=n + 1)[1:] / areas
    maxs = np.full(n + 1, -np.inf, np.float32)
    np.maximum.at(maxs, labels, values)
    sgns = np.bincount(labels, sign0[mask], minlength=n + 1)[1:]
    slices = ndimage.find_objects(lab)
    for k in range(n):
        if areas[k] < min_area:
            continue
        sl = slices[k]
        events.append({'frame': t, 'pulse': L, 'bbox': [sl[1].start, sl[0].start, sl[1].stop, sl[0].stop], 'area': int(areas[k]),
                       'mean': round(float(means[k]), 1), 'max': round(float(maxs[k + 1]), 1), 'polarity': '亮' if sgns[k] > 0 else '暗'})
    return events, globals_


def group_runs(events, gap=3, grow=24):
    """前后 gap 帧以内、框（各外扩 grow 像素）重叠的事件并成一串"""
    runs = []
    for e in sorted(events, key=lambda e: e['frame']):
        x0, y0, x1, y1 = e['bbox']
        hit = None
        for r in reversed(runs):
            if e['frame'] - r['last'] > gap:
                if e['frame'] - r['last'] > gap + 60:
                    break
                continue
            rx0, ry0, rx1, ry1 = r['bbox']
            if x0 - grow < rx1 and rx0 < x1 + grow and y0 - grow < ry1 and ry0 < y1 + grow:
                hit = r
                break
        if hit is None:
            runs.append({'first': e['frame'], 'last': e['frame'], 'bbox': list(e['bbox']), 'events': [e]})
        else:
            hit['last'] = max(hit['last'], e['frame'])
            hit['bbox'] = [min(hit['bbox'][0], x0), min(hit['bbox'][1], y0), max(hit['bbox'][2], x1), max(hit['bbox'][3], y1)]
            hit['events'].append(e)
    for r in runs:
        ev = r['events']
        r['frames'] = len({e['frame'] for e in ev})
        r['area'] = sum(e['area'] for e in ev)
        r['peak'] = max(ev, key=lambda e: e['area'] * e['mean'])
        r['mean'] = round(sum(e['mean'] * e['area'] for e in ev) / max(1, r['area']), 1)
        r['weight'] = round(sum(e['mean'] * e['area'] for e in ev))
    return runs


# ---------- 局部图 ----------
def crop_box(bbox, scale, src_w, src_h):
    """报的团（分析像素）换成原图上的裁切框：四周各留团宽高的一半、至少 48 像素，夹在画面里（框出了底边、右边 ffmpeg crop 会报错退出）"""
    x0, y0, x1, y1 = [int(v * scale) for v in bbox]
    mx, my = max(48, (x1 - x0) // 2), max(48, (y1 - y0) // 2)
    cx0, cy0 = max(0, x0 - mx), max(0, y0 - my)
    cx1, cy1 = min(x1 + mx, src_w), min(y1 + my, src_h)
    return (x0, y0, x1, y1), (cx0, cy0, cx1, cy1)


def export_crops(runs, req, meta):
    """分最高的几串各出一张：峰值那一下前后几帧按原像素裁出来横排，紫框 = 报的团，黄字是脉冲那几帧。只用来定位，不当细节证据"""
    crops = req.get('crops')
    if not crops:
        return {}
    out_dir, top = crops['dir'], crops['top']
    os.makedirs(out_dir, exist_ok=True)
    scale = meta['src_w'] / meta['w']
    made = {}
    for i, r in enumerate(sorted(runs, key=lambda r: -r['weight'])[:top]):
        pk = r['peak']
        t, L = pk['frame'], pk['pulse']
        (x0, y0, x1, y1), (cx0, cy0, cx1, cy1) = crop_box(pk['bbox'], scale, meta['src_w'], meta['src_h'])
        cw, ch = cx1 - cx0, cy1 - cy0
        nums = [n for n in range(t - 2, t + L + 2) if req['start'] <= n <= req['end']]
        if not nums or cw <= 0 or ch <= 0:
            continue
        cmd = [req['ffmpeg'], '-v', 'error', '-nostdin', *frame_range_args(nums[0], req['fps']), '-i', req['video'], '-map', '0:v:0',
               '-vf', f"{frame_select(nums[0], nums[-1], req['fps'])},crop={cw}:{ch}:{cx0}:{cy0}", '-fps_mode', 'passthrough', '-frames:v', str(len(nums)), '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-']
        raw = subprocess.run(cmd, capture_output=True, check=True).stdout
        tiles = []
        for k, n in enumerate(nums):
            seg = raw[k * cw * ch * 3:(k + 1) * cw * ch * 3]
            if len(seg) == cw * ch * 3:
                tiles.append((n, np.frombuffer(seg, dtype=np.uint8).reshape(ch, cw, 3).copy()))
        if not tiles:
            continue
        k = 640 / cw if cw > 640 else 1.0  # 大框缩小着看（定位用）；小框照原像素，不放大
        tw, th = max(1, round(cw * k)), max(1, round(ch * k))
        bar = 22
        sheet = np.zeros((th + bar, len(tiles) * tw, 3), dtype=np.uint8)
        for j, (n, im) in enumerate(tiles):
            if k != 1.0:
                im = cv2.resize(im, (tw, th), interpolation=cv2.INTER_AREA)
            sheet[bar:, j * tw:(j + 1) * tw] = im
            hit = t <= n < t + L
            color = (0, 255, 255) if hit else (200, 200, 200)
            cv2.putText(sheet, f'{n}' + (' <' if hit else ''), (j * tw + 3, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 1, cv2.LINE_AA)
            if hit:
                p0 = (j * tw + round((x0 - cx0) * k), bar + round((y0 - cy0) * k))
                p1 = (j * tw + round((x1 - cx0) * k), bar + round((y1 - cy0) * k))
                cv2.rectangle(sheet, p0, p1, (255, 0, 255), 1)
        name = os.path.join(out_dir, f"{crops.get('prefix', '')}{i + 1:02d}-帧{t}.png")
        # cv2.imwrite 在 Windows 上不认非 ASCII 路径：先编码再写
        ok, png = cv2.imencode('.png', sheet)
        if ok:
            with open(name, 'wb') as f:
                f.write(png.tobytes())
            made[id(r)] = os.path.basename(name)
    return made


def main():
    with open(sys.argv[1], encoding='utf-8') as f:
        req = {**DEFAULTS, **{k: v for k, v in json.load(f).items() if v is not None}}
    meta = {}
    total = req['end'] - req['start'] + 1
    began = time.monotonic()
    state = {'n': 0, 'next': time.monotonic() + 30}

    def on_frame(_fno):
        state['n'] += 1
        now = time.monotonic()
        if now >= state['next']:
            rate = state['n'] / max(1e-6, now - began)
            print(f"闪烁：已分析 {state['n']}/{total} 帧（{rate:.1f} 帧/秒，还要约 {(total - state['n']) / max(rate, 1e-6) / 60:.1f} 分钟）", file=sys.stderr, flush=True)
            state['next'] = now + 30

    params = {k: req[k] for k in DEFAULTS}
    cache = WindowCache(req['cache'], params) if req.get('cache') else None
    events, globals_ = detect(video_frames(req, meta), req['thr'], req['radius'], req['maxPulse'], req['minArea'], req['globalFrac'], on_frame, cache)
    if state['n'] < total:
        raise SystemExit(f'只解出 {state["n"]} 帧，要 {total} 帧（视频比报的短，或者帧率不恒定）')
    runs = group_runs(events)
    scale = meta['src_w'] / meta['w']
    for r in runs:
        r['bbox_src'] = [int(v * scale) for v in r['bbox']]
    crops = export_crops(runs, req, meta)
    for r in runs:
        if id(r) in crops:
            r['crop'] = crops[id(r)]
    if cache:
        cache.save()
        print(f'闪烁：{cache.hits}/{cache.count} 个窗口复用，其他重新计算', file=sys.stderr)
    result = {'meta': meta, 'params': params, 'frames': state['n'], 'elapsedSec': round(time.monotonic() - began, 1),
              'runs': runs, 'globals': globals_, 'events': len(events), 'total': sum(r['weight'] for r in runs)}
    with open(req['out'], 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False)
    print(json.dumps({'runs': len(runs), 'globals': len(globals_), 'events': len(events)}))


if __name__ == '__main__':
    main()
