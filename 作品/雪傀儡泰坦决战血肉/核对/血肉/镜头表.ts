// 核对-血肉 的视图：编号照分镜，机位、布光按那一格的颜色来。第 i 个视图从第 i + 1 小节第 1 拍起，拍子和正片一样踩。
import { beatAt } from '../../手书/节拍.ts';
import { mixLook, redDark, type Look } from '../../手书/布光.ts';
import type { Shot, ShotFrame, ShotClock } from '../../手书/镜头.ts';

type View = { key: string; terrain?: Shot['terrain']; frame: (clock: ShotClock) => ShotFrame };

/** 品红对冷蓝：眼睛自己是光源，冷蓝从左上勾边 */
const eyeLight: Look = mixLook(redDark, {
  sky: { top: '#0b1230', horizon: '#3a1440', bottom: '#12060f', spread: 0.6, strength: 0.9, stars: 0 },
  sun: { dir: [-0.62, -0.55, 0.56], color: '#7fa8ff', strength: 0.62 },
  shade: { up: '#2b2c66', down: '#3a0d2c', strength: 0.34 },
  kick: { dir: [0.75, -0.2, -0.35], color: '#ff2f9a', strength: 0.4 },
  ink: { fadeFrom: 60, fadeTo: 260, width: 6 },
  fog: { color: '#1a0a20', near: 60, far: 400, max: 0.6 },
  focus: { dist: 40, depth: 60, blur: 0 },
});

const views: readonly View[] = [
  {
    key: '转台',
    frame: ({ k }) => ({
      cam: { pos: [Math.sin((k - 0.5) * 1.9) * 92, -Math.cos((k - 0.5) * 1.9) * 92, 8], tgt: [0, 0, 19], lens: 46 },
      look: mixLook(eyeLight, { sky: { top: '#5b7fb8', horizon: '#c8d6ee', bottom: '#8fa3c4' }, sun: { color: '#fff0e0', strength: 0.95 }, shade: { up: '#8794c8', down: '#6a4a78', strength: 0.5 }, kick: { strength: 0.15 }, grade: { vignette: 0.2 } }),
    }),
  },
  {
    key: 'S11',
    frame: () => ({
      cam: { pos: [5, -37, 13.5], tgt: [0.6, -15, 18.6], lens: 34 },
      look: mixLook(eyeLight, { lamps: [{ pos: [0, -28, 17.5], radius: 24, color: '#ff4fe0', strength: 2, wrap: 0.25 }] }),
    }),
  },
  {
    key: 'S22a',
    frame: () => ({
      cam: { pos: [-8, -39, 12], tgt: [1.5, -14, 18.5], lens: 30 },
      look: mixLook(eyeLight, { lamps: [{ pos: [0, -27, 18.5], radius: 40, color: '#ff66e8', strength: 4, wrap: 0.25 }], bloom: { strength: 1.1 } }),
    }),
  },
];

export const checkShots: readonly Shot[] = views.map((v, i) => ({ key: v.key, start: i === 0 ? 0 : beatAt(i + 1), end: beatAt(i + 2), terrain: v.terrain ?? null, frame: v.frame }));
export const checkEnd = beatAt(views.length + 1);
