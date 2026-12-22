// 核对-画风 的三个视图：雪原漫行、红光对峙、夜暴雪。用旧地形包试三渲二画布的着色、描边、影子、雾和风雪。
import { barSec, beatAt } from '../../演出/节拍.ts';
import { clearSnow, mixLook, redDark, stormNight } from '../../演出/布光.ts';
import { liveCam } from '../../演出/卡点.ts';
import type { Shot } from '../../演出/镜头.ts';
import { sceneStage } from '../../演出/舞台.ts';

const terrain = { pack: '雪原血肉-1207', far: 460, heightRange: [0, 160] as [number, number] };
export const spot: [number, number, number] = [864, -574, 88];

/** 泰坦替身站的地方 */
export const titanAt: [number, number, number] = [894, -554, 84];

export const checkShots: readonly Shot[] = [
  {
    key: '漫行',
    start: 0,
    end: beatAt(2),
    terrain,
    stage: sceneStage,
    frame: ({ k }) => ({
      cam: { pos: [spot[0] + 1.2 + k * 1.2, spot[1] - 4.6, spot[2] + 1.15], tgt: [spot[0] + 1.2 + k * 1.2, spot[1], spot[2] + 1.35], lens: 44 },
      look: mixLook(clearSnow, { focus: { dist: 4.6, depth: 2.2, blur: 9 }, dapple: { amount: 1, scale: 0.42, edge: { at: [spot[0] + 1.2, spot[1], spot[2]], dir: [1, 0, 0], soft: 1.6 } } }),
    }),
  },
  {
    key: '对峙',
    start: beatAt(2),
    end: beatAt(3),
    terrain,
    stage: sceneStage,
    frame: () => ({
      cam: { pos: [spot[0], spot[1] - 6.4, spot[2] + 1.5], tgt: [spot[0], spot[1], spot[2] + 1.5], lens: 42 },
      look: mixLook(redDark, { lamps: [{ pos: [spot[0], spot[1] - 2.4, spot[2] + 0.5], radius: 4.2, color: '#ffffff', strength: 3.2, wrap: 0.2 }] }),
    }),
  },
  {
    key: '暴雪',
    start: beatAt(3),
    end: beatAt(3) + barSec,
    terrain,
    stage: sceneStage,
    frame: ({ film }) => {
      const base = mixLook(stormNight, {
        sun: { dir: [-0.75, -0.42, 0.5], color: '#dcebff', strength: 1.25 },
        shade: { up: '#4a6fd0', down: '#3a3f86', strength: 0.4 },
        storm: { density: 1.15, clear: 62, wind: 34, fall: 12, strength: 0.62, color: '#8fb4f5' },
        fog: { color: '#2c4a86' },
        focus: { dist: 62, depth: 60, blur: 6 },
        lamps: [
          { pos: [titanAt[0] - 6, titanAt[1] - 24, titanAt[2] + 14], radius: 60, color: '#ffd9a0', strength: 1.1, wrap: 0.3 },
          { pos: [titanAt[0] + 20, titanAt[1] - 8, titanAt[2] + 6], radius: 40, color: '#6fb6ff', strength: 1.4, wrap: 0.3 },
        ],
        grade: { exposure: 1.1, contrast: 1.24, vignette: 0.7 },
      });
      return {
        cam: liveCam({ pos: [titanAt[0] - 16, titanAt[1] - 50, titanAt[2] + 3], tgt: [titanAt[0] + 1, titanAt[1], titanAt[2] + 30], lens: 25 }, 0.3, film),
        look: base,
      };
    },
  },
];
