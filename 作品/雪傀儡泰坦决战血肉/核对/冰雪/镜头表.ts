// 核对-冰雪 的视图：机位、布光照分镜定。每个视图从整拍起，摆动的左右、拍点和成片里一样；成片拿去用时把 frame 里的机位搬走，坐标原点换成泰坦或巨山的位置。
import { beatAt, beatSec } from '../../手书/节拍.ts';
import { mixLook, stormNight, type Look } from '../../手书/布光.ts';
import type { Shot, ShotFrame, ShotClock } from '../../手书/镜头.ts';

type View = { key: string; beats: number; frame: (clock: ShotClock) => ShotFrame };

/** 决战底色：深蓝夜，主光从左后上方来，雪面近白；血肉一侧的红光压低 */
const night: Look = mixLook(stormNight, {
  sky: { top: '#071026', horizon: '#2b4f94', bottom: '#142143', spread: 0.6 },
  sun: { dir: [-0.62, -0.42, 0.66], color: '#e2f1ff', strength: 1.0 },
  shade: { up: '#3b66c8', down: '#232c6a', strength: 0.4 },
  kick: { dir: [0.9, 0.1, 0.1], color: '#ff2f57', strength: 0.12 },
  fog: { color: '#28467f', strength: 0.8, near: 60, far: 520, max: 0.7 },
  storm: { density: 1, wind: 26, fall: 9, color: '#cfe4ff', strength: 0.85, streak: 1 },
  // 风雪在合成里画，跟着背景一起虚，雪粒就糊了：暴雪的镜头不开景深
  focus: { blur: 0 },
});

const views: readonly View[] = [
  {
    key: 'S18a',
    beats: 2,
    frame: () => ({
      cam: { pos: [0, -88, 9], tgt: [0, 0, 24.5], lens: 24 },
      look: mixLook(night, { storm: { clear: 100, reach: 420, veil: 0.8 }, lamps: [{ pos: [75, 172, 138], radius: 150, color: '#ff3fd0', strength: 5, wrap: 0.3 }] }),
      far: 1400,
    }),
  },
  {
    key: 'S18b',
    beats: 2,
    frame: () => ({
      cam: { pos: [12, -92, 13], tgt: [14, 0, 30], lens: 28 },
      look: mixLook(night, { storm: { clear: 125 } }),
      far: 1400,
    }),
  },
];

let at = beatAt(1);
const starts = views.map((v) => {
  const start = at;
  at += v.beats * beatSec;
  return start;
});
export const checkEnd = at;
export const checkShots: readonly Shot[] = views.map((v, i) => ({ key: v.key, start: i === 0 ? 0 : starts[i]!, end: starts[i]! + v.beats * beatSec, terrain: null, frame: v.frame }));
