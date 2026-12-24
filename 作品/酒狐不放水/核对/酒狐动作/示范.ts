// 几段示范动作，照戏里的写法排（走位轨、关键姿态、跑步），连着看头发尾巴怎么甩、步子稳不稳。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import { facing, moveTrack, type MoveKey, type PosAt } from '../../场/1-教堂前/轨.ts';
import { breathe, cut, key, runner } from '../../场/1-教堂前/戏/小工具.ts';
import type { FaceKey } from '../../角色/酒狐表情.ts';
import type { FoxMoment } from '../../角色/酒狐飘动.ts';
import { withInertia } from '../../角色/酒狐惯性.ts';
import { dualRunHands, foxPoses, foxShiver, foxTrack, type FoxKey } from '../../角色/酒狐姿势.ts';
import type { FoxHold } from '../../角色/酒狐.tsx';

export type Demo = { name: string; hold: FoxHold; at: (t: number) => FoxMoment; faces: readonly FaceKey[]; wind?: (t: number) => V3; /** 从第几秒看起，每几帧一格，一页几格 */ from: number; every: number; cells: number };

/** 平常的微风：1 格/秒上下，慢慢换向 */
export const breeze = (t: number): V3 => { const gust = 1 + 0.6 * Math.sin(t * 0.83 + 1.2) + 0.5 * Math.sin(t * 2.17) * Math.sin(t * 0.41), turn = 0.7 + 0.5 * Math.sin(t * 0.37); return [Math.cos(turn) * gust, Math.sin(turn) * gust, 0]; };
const far: PosAt = () => [60, 0, 0];
const demo = (name: string, hold: FoxHold, move: readonly MoveKey[], keys: (at: PosAt) => readonly FoxKey[], view: readonly [from: number, every: number], o: { faces?: readonly FaceKey[]; cells?: number; lookAt?: PosAt; locked?: readonly (readonly [number, number])[]; spin?: (t: number) => number; cuts?: readonly number[]; wind?: (t: number) => V3 } = {}): Demo => {
  const at = moveTrack(move), pose = foxTrack(keys(at)), turn = facing(at, o.lookAt ?? far, o.cuts, { locked: o.locked });
  return { name, hold, wind: o.wind, faces: o.faces ?? [{ t: 0, face: 'focus' }], at: withInertia(at, (t) => turn(t) + (o.spin?.(t) ?? 0), pose, { cuts: o.cuts, leftArm: () => (hold === 'R' ? 1 : 0) }), from: view[0], every: view[1], cells: o.cells ?? 15 };
};

export const demos: readonly Demo[] = [
  demo('站着，有风', 'R', [{ t: 0, p: [0, 0, 0] }], () => [key(0, breathe('guard', 1.2))], [2, 8]),
  demo('按柄蓄势，迎面大风越来越猛', 'none', [{ t: 0, p: [0, 0, 0] }], () => [key(0, 'iai')], [0.3, 6], { faces: [{ t: 0, face: 'cold' }], wind: (t) => [-22 * Math.min(1, Math.max(0, t - 0.4)), 0, 0] }),
  ...([[26, 'R'], [10, 'both']] as const).map(([speed, hold]) => demo(`一直跑，每秒 ${speed} 格，一帧一格`, hold, [{ t: 0, p: [0, 0, 0] }, { t: 2, p: [speed * 2, 0, 0], ease: 'linear' }], (at) => [key(0, runner(at, 0, 2, hold === 'both' ? dualRunHands : undefined))], [1, 1], { cells: 21 })),
  demo('冲刺 26 米每秒，急停，回头', 'R', [{ t: 0, p: [0, 0, 0] }, { t: 0.6, p: [0, 0, 0] }, { t: 1.4, p: [21, 0, 0], ease: 'dash' }, { t: 1.62, p: [22.2, 0, 0], ease: 'fling' }], (at) => [key(0, 'guard'), key(0.55, 'guard'), key(0.68, runner(at, 0.5, 1.6)), key(1.24, runner(at, 0.5, 1.6)), key(1.36, 'brake', 'out'), key(1.7, 'brake'), key(2.05, 'guard')], [0.6, 3], { faces: [{ t: 0, face: 'focus' }, { t: 0.6, face: 'fierce' }], cells: 28 }),
  demo('原地转身斩', 'R', [{ t: 0, p: [0, 0, 0] }], () => [key(0, 'guard'), ...cut(0.8, 'sweepWind', 'sweepEnd'), key(1.2, 'sweepEnd'), key(1.5, 'guard')], [0.55, 3], { lookAt: (t) => (t < 0.62 ? [-60, 0, 0] : [60, 0, 0]) }),
  demo('跳起，落地', 'R', [{ t: 0, p: [0, 0, 0] }, { t: 0.5, p: [0, 0, 0] }, { t: 1.2, p: [7, 0, 0], ease: 'linear', hop: 3 }, { t: 1.4, p: [7.8, 0, 0], ease: 'fling' }], () => [key(0, 'guard'), key(0.4, 'crouch'), key(0.48, 'crouch'), key(0.56, 'leap', 'out'), key(0.8, 'tuck'), key(1.08, 'chopWind'), key(1.2, 'chopEnd', 'snap'), key(1.5, 'chopEnd'), key(1.9, 'guard')], [0.45, 4], { cells: 21 }),
  demo('挨一下，打飞，落地滑停', 'R', [{ t: 0, p: [0, 0, 0] }, { t: 0.5, p: [0, 0, 0] }, { t: 1.15, p: [-9, 0, 0], ease: 'fling', hop: 2.2 }, { t: 1.6, p: [-11.4, 0, 0], ease: 'fling' }], () => [key(0, 'guard'), key(0.5, 'guard'), key(0.54, 'struck', 'snap'), key(0.62, 'struck'), key(0.86, 'hurt', 'out'), key(1, 'hurt'), key(1.16, 'skid', 'out'), key(1.7, 'skid'), key(2.1, 'guard')], [0.47, 4], { locked: [[0, 9]], cells: 21, faces: [{ t: 0, face: 'focus' }, { t: 0.5, face: 'hurt', sec: 0.04 }, { t: 1.2, face: 'strain' }, { t: 1.8, face: 'fierce' }] }),
  demo('往后空翻一整圈', 'R', [{ t: 0, p: [0, 0, 0] }, { t: 0.5, p: [0, 0, 0] }, { t: 1.1, p: [-5, 0, 0], ease: 'linear', hop: 2.4 }, { t: 1.35, p: [-5.8, 0, 0], ease: 'fling' }], () => [key(0, 'guard'), key(0.4, 'crouch'), key(0.48, 'crouch'), key(0.56, { ...foxPoses.leap, pitch: 10 }, 'out'), key(0.72, { ...foxPoses.tuck, pitch: 130 }, 'linear'), key(0.92, { ...foxPoses.tuck, pitch: 270 }, 'linear'), key(1.06, { ...foxPoses.land, ground: 0, pitch: 360 + foxPoses.land.pitch }, 'linear'), key(1.06, { ...foxPoses.land, ground: 0 }), key(1.12, 'land', 'out'), key(1.5, 'guard')], [0.45, 4], { locked: [[0, 9]], cells: 21 }),
  demo('双刀冲刺中转一整圈', 'both', [{ t: 0, p: [0, 0, 0] }, { t: 1.6, p: [38, 0, 0], ease: 'linear' }], (at) => { const run = runner(at, 0, 1.6, dualRunHands); return [key(0, run), key(0.75, run), key(0.82, 'spin', 'out'), key(1.04, 'spin'), key(1.12, run)]; }, [0.55, 3], { spin: (t) => 360 * Math.min(1, Math.max(0, (t - 0.78) / 0.26)) }),
  demo('单膝钉住硬扛，左手刀贴地一划', 'both', [{ t: 0, p: [0, 0, 0] }], () => [key(0, 'pant'), key(0.25, 'pant'), key(0.5, 'kneelBrace', 'out'), key(0.6, foxShiver('kneelBrace')), key(1.3, foxShiver('kneelBrace', 1.6)), key(1.48, 'kneelWind', 'inOut'), key(1.54, 'kneelWind'), key(1.62, 'kneelCut', 'snap'), key(2.1, 'kneelCut')], [0.25, 5], { cells: 21, faces: [{ t: 0, face: 'tired' }, { t: 0.4, face: 'strain' }, { t: 1.45, face: 'fierce' }], wind: (t) => [-9 * Math.min(1, Math.max(0, t - 0.4) * 3), 0, 2] }),
  demo('瞬移到别处', 'R', [{ t: 0, p: [0, 0, 0] }, { t: 1, p: [0, 0, 0] }, { t: 1.01, p: [14, 5, 0], cut: true }], () => [key(0, 'guard'), key(1, 'guard'), key(1.01, foxPoses.stare, 'hold')], [0.95, 2], { cuts: [1.005] }),
];
