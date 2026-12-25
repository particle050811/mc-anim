// 开头第一镜酒狐用哪一版，和怎么接进开头那一段（开头.ts、开头-画面.tsx）。换版只改 foxTake 那一行。各版做什么见各自文件头，并排看用 核对-开头酒狐。纯数据、纯函数。
import { cue } from './开头-走位.ts';
import { take as walkUp } from './开头-酒狐-甲.ts';
import { take as passBy } from './开头-酒狐-乙.ts';
import { take as akimbo } from './开头-酒狐-丙.ts';
import { take as pushIn } from './开头-酒狐-丁.ts';
import type { FoxTake } from './开头-酒狐-共用.ts';
import type { FoxPart, Shot } from './类型.ts';

/** 甲、乙、丙、丁 */
export const foxTakes = { walkUp, passBy, akimbo, pushIn } as const satisfies Record<string, FoxTake>;
export const foxTake: FoxTake = foxTakes.passBy;

const first = (t: number) => t < cue.hall - 1e-6;
/** 第一镜换成 take 的，后面照原来的 */
export const withTake = (take: FoxTake, rest: FoxPart): FoxPart => ({
  ...rest,
  at: (t) => (first(t) ? take : rest).at(t),
  yaw: (t) => (first(t) ? take.yaw(t) : rest.yaw!(t)),
  // 切镜两边的惯性互不相看：不写的话，切走前 0.15 秒她就提前往第二镜的姿势晃
  cuts: [cue.hall, ...(rest.cuts ?? [])],
  poses: [...take.poses, { t: cue.hall - 1e-3, pose: take.poses.at(-1)!.pose }, ...rest.poses.filter((k) => k.t >= cue.hall - 1e-6)],
  faces: [...take.faces, ...(rest.faces ?? []).filter((k) => k.t >= cue.hall - 1e-6)],
  earFlicks: take.earFlicks ?? [],
  gear: (t) => (first(t) ? take : rest).gear(t),
});
export const takeShot = (take: FoxTake): Shot => ({ name: `0-01 ${take.name}`, from: 0, cam: take.cam });
