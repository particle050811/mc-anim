// 核对-角色 的视图：每个一小节（2.596 秒，第 1 拍起），键是分镜编号加短名。
import { barSec, beatAt } from '../../手书/节拍.ts';
import { clearSnow, mixLook, stormNight, type Look } from '../../手书/布光.ts';
import type { Cam } from '@engine/core/机位.ts';
import type { Shot, ShotClock } from '../../手书/镜头.ts';

type View = { key: string; cam: (c: ShotClock) => Cam; look: (c: ShotClock) => Look; near?: number; far?: number };

const day = mixLook(clearSnow, { focus: { dist: 80, depth: 200, blur: 4 }, fog: { near: 300, far: 1200 }, ink: { fadeFrom: 60, fadeTo: 260 } });
const night = mixLook(stormNight, { storm: { clear: 120, density: 0.5 } });
const views: readonly View[] = [
  { key: '试-正面', cam: () => ({ pos: [18, -96, 22], tgt: [0, 0, 26], lens: 40 }), look: () => day },
  { key: '试-夜', cam: () => ({ pos: [-20, -48, 4], tgt: [0, 0, 29], lens: 24 }), look: () => night },
  { key: '试-背', cam: () => ({ pos: [-40, 78, 14], tgt: [0, 0, 26], lens: 36 }), look: () => day },
  { key: '试-头', cam: () => ({ pos: [16, -40, 38], tgt: [0, 0, 39], lens: 40 }), look: () => night },
];

export const checkShots: readonly Shot[] = views.map((v, i) => ({
  key: v.key,
  start: i === 0 ? 0 : beatAt(1 + i),
  end: beatAt(2 + i),
  terrain: null,
  frame: (clock) => ({ cam: v.cam(clock), look: v.look(clock), ...(v.near ? { near: v.near } : {}), ...(v.far ? { far: v.far } : {}) }),
}));
export const reelEnd = beatAt(views.length) + barSec;
