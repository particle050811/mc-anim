"""anim_py.闪烁：平移的画面不报、一帧冒出的亮块报一下、整帧闪白另列、前后几帧的团并成一串。
要 numpy、scipy、opencv（不在项目锁里，anim verify flicker 用 uv run --with 临时装）：项目 venv 里没有就跳过，要跑照 pipeline/验收/闪烁命令.ts 的 flickerPyDeps 带上：
  PYTHONPATH=py uv run --no-project --with pytest --with numpy==2.4.6 --with scipy==1.17.1 --with opencv-python-headless==5.1.0.95 python -m pytest py/tests/test_闪烁.py
"""
import pytest

np = pytest.importorskip('numpy')
pytest.importorskip('scipy')
pytest.importorskip('cv2')

from anim_py.闪烁 import DEFAULTS, crop_box, detect, group_runs  # noqa: E402

W, H = 160, 90


def texture():
    from scipy import ndimage  # pyright: ignore[reportMissingImports]
    rng = np.random.default_rng(0)
    big = ndimage.gaussian_filter(rng.random((H + 40, W + 120)).astype(np.float32), 2.0)
    return (big - big.min()) / (big.max() - big.min()) * 200 + 20


def panning(n, edit=None):
    """镜头每帧右移 2 像素的一串帧；edit(帧号, 亮度) 改某几帧"""
    big = texture()
    for t in range(n):
        lum = big[20:20 + H, 2 * t:2 * t + W].copy()
        if edit:
            edit(t, lum)
        yield t, lum


def run(frames):
    d = DEFAULTS
    return detect(frames, d['thr'], d['radius'], d['maxPulse'], d['minArea'], d['globalFrac'])


def test_panning_is_not_flicker():
    events, globals_ = run(panning(12))
    assert events == [] and globals_ == []


def test_one_frame_blob_is_reported_once():
    def blob(t, lum):
        if t == 5:
            lum[40:52, 70:82] += 80

    events, globals_ = run(panning(12, blob))
    assert globals_ == []
    assert {(e['frame'], e['pulse'], e['polarity']) for e in events} == {(5, 1, '亮')}
    x0, y0, x1, y1 = events[0]['bbox']
    assert x0 <= 70 and y0 <= 40 and x1 >= 82 and y1 >= 52
    runs = group_runs(events)
    assert len(runs) == 1 and runs[0]['first'] == runs[0]['last'] == 5


def test_whole_frame_flash_goes_to_globals():
    def flash(t, lum):
        if t == 6:
            lum += 60

    events, globals_ = run(panning(12, flash))
    assert events == []
    assert [(g['frame'], g['pulse'], g['polarity']) for g in globals_] == [(6, 1, '亮')]


def test_group_runs_merges_nearby_overlapping():
    ev = [{'frame': f, 'pulse': 1, 'bbox': [10, 10, 20, 20], 'area': 50, 'mean': 30.0, 'max': 40.0, 'polarity': '亮'} for f in (3, 5, 8)]
    ev.append({'frame': 30, 'pulse': 1, 'bbox': [10, 10, 20, 20], 'area': 10, 'mean': 20.0, 'max': 25.0, 'polarity': '暗'})
    runs = group_runs(ev)
    assert [(r['first'], r['last'], r['frames']) for r in runs] == [(3, 8, 3), (30, 30, 1)]
    assert runs[0]['weight'] == 4500


def test_crop_box_stays_inside_frame():
    (x0, y0, x1, y1), (cx0, cy0, cx1, cy1) = crop_box([950, 530, 960, 540], 4, 3840, 2160)
    assert (x1, y1) == (3840, 2160) and (cx1, cy1) == (3840, 2160) and cx0 < x0 and cy0 < y0


def test_window_cache_preserves_order_and_rechecks_every_changed_neighbor(tmp_path):
    from anim_py.闪烁 import WindowCache

    def edit(t, lum):
        if t == 4:
            lum[20:32, 40:52] += 80
        if t == 9:
            lum += 60

    def analyse(frames, cache):
        d = DEFAULTS
        return detect(frames, d['thr'], d['radius'], d['maxPulse'], d['minArea'], d['globalFrac'], cache=cache)

    path = tmp_path / '窗口.gz'
    cold = WindowCache(path, DEFAULTS)
    frames = list(panning(14, edit))
    assert analyse(frames, cold) == run(frames)
    cold.save()
    hot = WindowCache(path, DEFAULTS)
    shifted = [(i + 5, lum) for i, lum in frames]
    assert analyse(shifted, hot) == run(shifted)
    assert hot.hits == hot.count == 23
    partial = WindowCache(path, DEFAULTS)
    frames[6][1][20, 30] += .01  # 即使不改变光流输入的整数亮度，也必须复算
    assert analyse(frames, partial) == run(frames)
    assert partial.count - partial.hits == 7  # 三个三帧窗、四个四帧窗
    assert not WindowCache(path, {**DEFAULTS, 'radius': 2}).windows
    path.write_bytes(b'broken')
    assert not WindowCache(path, DEFAULTS).windows


def test_window_cache_keeps_recent_results_when_full(tmp_path, monkeypatch):
    import gzip
    from anim_py import 闪烁
    path = tmp_path / '事件.json.gz'
    cache = 闪烁.WindowCache(path, DEFAULTS)
    cache.windows = {str(i) * 64: [[], []] for i in range(6)}
    monkeypatch.setattr(闪烁, 'CACHE_LIMIT', 256)
    cache.save()
    assert len(gzip.decompress(path.read_bytes())) <= 256
    assert list(闪烁.WindowCache(path, DEFAULTS).windows) == ['4' * 64, '5' * 64]
