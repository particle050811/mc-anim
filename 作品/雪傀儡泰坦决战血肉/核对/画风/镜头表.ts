// 核对-画风 的三个视图：雪原漫行、红光对峙、夜暴雪。用旧地形包试手书画布的着色、描边、影子、雾和风雪。
import { barSec, beatAt } from '../../手书/节拍.ts';
import { clearSnow, mixLook, redDark, stormNight } from '../../手书/布光.ts';
import type { Shot } from '../../手书/镜头.ts';

const terrain = { pack: '雪原血肉-1207', far: 460, heightRange: [0, 160] as [number, number] };
export const spot: [number, number, number] = [864, -574, 88];

export const checkShots: readonly Shot[] = [
  {
    key: '漫行',
    start: 0,
    end: beatAt(2),
    terrain,
    frame: ({ k }) => ({
      cam: { pos: [spot[0] + 0.6 + k * 1.2, spot[1] - 5.6, spot[2] + 1.35], tgt: [spot[0] + 0.6 + k * 1.2, spot[1], spot[2] + 1.55], lens: 46 },
      look: mixLook(clearSnow, { focus: { dist: 5.6, depth: 2.2, blur: 7 } }),
    }),
  },
  {
    key: '对峙',
    start: beatAt(2),
    end: beatAt(3),
    terrain,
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
    frame: () => ({
      cam: { pos: [spot[0] - 14, spot[1] - 60, spot[2] + 8], tgt: [spot[0] + 34, spot[1] + 20, spot[2] + 28], lens: 26 },
      look: mixLook(stormNight, { storm: { clear: 80 } }),
    }),
  },
];
