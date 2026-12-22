// 分镜的骨架：全片是一串镜头，每个镜头在全片时间上占一段 [start, end)，用纯函数给出那一刻的机位和布光。
// 画面（画布.tsx 摆相机）和地形加载计划（段的 地形视图.ts）读同一个函数，算出来的区段才对得上。
// 镜头文件在 镜头/<名>/镜头.ts（纯模块，段.ts 也读）和 镜头/<名>/画面.tsx（摆角色、特效）。换成地形视图在 镜头地形.ts。
import type { Cam } from '@engine/core/机位.ts';
import type { Look } from './布光.ts';
import { beatAt } from './节拍.ts';
import { sceneStage, stageCam, stageLook, type Stage } from './舞台.ts';

export type ShotClock = {
  /** 镜内秒 */
  sec: number;
  /** 离镜头结束还有几秒 */
  left: number;
  /** 0～1 */
  k: number;
  /** 全片秒，摆动、风雪、拍点按它算 */
  film: number;
};
export type ShotFrame = { cam: Cam; look: Look; near?: number; far?: number };
/** 用哪个地形包：far 是画到多远（米） */
export type TerrainUse = { pack: string; far: number; heightRange: [number, number]; /** 挖掉的盒子（游戏坐标，两端都含）；数组要写成常量，换一个就重取地形 */ cutouts?: { from: number[]; to: number[] }[] };
export type Shot = {
  /** 编号加短名，如 S05-血肉家畜；同时是 镜头/ 下的目录名 */
  key: string;
  start: number;
  end: number;
  terrain: TerrainUse | null;
  stage: Stage;
  /** 场景坐标的机位、布光（已从舞台换过来） */
  frame: (clock: ShotClock) => ShotFrame;
};

/** 镜头按拍子写：从第 bar 小节第 beat 拍起，长 beats 拍；全片头尾两镜用 start、end 直接给秒。frame 里的机位、灯位按舞台坐标写 */
export const defineShot = (d: { key: string; bar: number; beat?: number; beats: number; start?: number; end?: number; terrain: TerrainUse | null; stage?: Stage; frame: (clock: ShotClock) => ShotFrame }): Shot => {
  const stage = d.stage ?? sceneStage;
  return {
    key: d.key,
    start: d.start ?? beatAt(d.bar, d.beat ?? 1),
    end: d.end ?? beatAt(d.bar, (d.beat ?? 1) + d.beats),
    terrain: d.terrain,
    stage,
    frame: (clock) => {
      const f = d.frame(clock);
      return { ...f, cam: stageCam(stage, f.cam), look: stageLook(stage, f.look) };
    },
  };
};

export const clockIn = (shot: Shot, film: number): ShotClock => {
  // 切点那一帧可能早到不足半帧（shotAt），镜内时间从 0 起
  const sec = Math.max(0, film - shot.start);
  return { sec, left: shot.end - film, k: Math.min(1, Math.max(0, sec / (shot.end - shot.start))), film };
};

/** 全片第 film 秒在哪个镜头里。切点取离它最近的那一帧（差不到半帧就算到了） */
export const shotAt = (shots: readonly Shot[], film: number): Shot => {
  for (let i = shots.length - 1; i >= 0; i--) if (film >= shots[i]!.start - 1 / 120) return shots[i]!;
  return shots[0]!;
};

/** 这些镜头用到的地形包，给 段.ts 的 terrain */
export const packsOf = (shots: readonly Shot[]): string[] => [...new Set(shots.flatMap((shot) => (shot.terrain ? [shot.terrain.pack] : [])))];
