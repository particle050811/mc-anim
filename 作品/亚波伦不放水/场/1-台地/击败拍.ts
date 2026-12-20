import { hermite, lerp, lerpV, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/model/parts.tsx';
import { steveDropCount, deathDropTrack } from '../../角色/史蒂夫掉落轨迹.ts';
import { terracePoint } from './布局.ts';
import { actStart, actDur, secAt, shotStart, landingShotDur, v6Start, performanceClock, yaBoLunBeats, landSec, standStillSec, cursorMove, cursorAt } from './击败时刻.ts';
import { dashProgress, steveFoot, eyeHeight, act5StartPos } from './齐放拍.ts';

export { actStart, actDur, secAt, shotStart, landingShotDur, v6Start, performanceClock, yaBoLunBeats, landSec, standStillSec, cursorMove, cursorAt };

export const towardYaBoLun: V3 = (() => {
  const [x, y] = [act5StartPos[0] - steveFoot[0], act5StartPos[1] - steveFoot[1]];
  const vecLength = Math.hypot(x, y);
  return [x / vecLength, y / vecLength, 0];
})();
/** 往她 往右转 90 度（从上往下看顺时针） */
export const rightDir: V3 = [towardYaBoLun[1], -towardYaBoLun[0], 0];
/** 从史蒂夫脚底往她那边 前 格、往右 右 格、比他脚底高 高 格的点 */
const airPoint = (forward: number, right: number, height: number): V3 => [steveFoot[0] + towardYaBoLun[0] * forward + rightDir[0] * right, steveFoot[1] + towardYaBoLun[1] * forward + rightDir[1] * right, steveFoot[2] + height];

export const dashTo: V3 = airPoint(5.5, 0, 5);
const driftFlat = airPoint(4.2, 3.6, 4.5);
/** 站脚仍在 V6 掉落物之间；大半水平速度在脚落地前卸掉。 */
const standFlat = airPoint(1.2, 3.4, 0);
const glideDist = 0.48;
const glideSpeed = (2 * glideDist) / yaBoLunBeats.glideSec;
const flatDir: V3 = (() => {
  const [x, y] = [standFlat[0] - driftFlat[0], standFlat[1] - driftFlat[1]];
  const vecLength = Math.hypot(x, y);
  return [x / vecLength, y / vecLength, 0];
})();
const groundPoint = (p: V3): V3 => terracePoint(p[0], -p[1]);
const standFoot: V3 = groundPoint(standFlat);
export const landFoot: V3 = groundPoint([standFlat[0] - flatDir[0] * glideDist, standFlat[1] - flatDir[1] * glideDist, 0]);
const driftTo: V3 = [standFlat[0] - flatDir[0] * 2.2, standFlat[1] - flatDir[1] * 2.2, driftFlat[2]];
const mixVec3 = (a: V3, b: V3, u: number) => lerpV(a, b, u) as V3;
const driftStart = yaBoLunBeats.dashStart + yaBoLunBeats.dashDur;
const driftDur = yaBoLunBeats.descendStart - driftStart;
const driftAt = (sec: number) => mixVec3(dashTo, driftTo, smoothstep01((sec - driftStart) / driftDur));
const arcStart = driftAt(shotStart.landing);
const driftPhase = (shotStart.landing - driftStart) / driftDur;
const driftRate = 6 * driftPhase * (1 - driftPhase) / driftDur;

/** 她的脚底（七版的编排钟） */
export const positionAtElapsed = (s: number): V3 => {
  const { dashStart, dashDur, descendStart, descendSec } = yaBoLunBeats;
  const dashEnd = dashStart + dashDur;
  if (s < dashEnd) return mixVec3(act5StartPos, dashTo, dashProgress((s - dashStart) / dashDur, 0.1, 0.3));
  if (s < shotStart.landing) return driftAt(s);
  const landTime = descendStart + descendSec;
  if (s < landTime) {
    const arcDur = landTime - shotStart.landing;
    const progress = (s - shotStart.landing) / arcDur;
    const bank = 0.85 * Math.sin(Math.PI * progress) ** 2;
    const horizontal = (axis: 0 | 1) => hermite(arcStart[axis], (driftTo[axis] - dashTo[axis]) * driftRate * arcDur, landFoot[axis], flatDir[axis] * glideSpeed * arcDur, progress) + rightDir[axis] * bank;
    const height = s < descendStart ? driftAt(s)[2] : lerp(driftTo[2], landFoot[2], dashProgress((s - descendStart) / descendSec, 0.10, 0.52));
    return [horizontal(0), horizontal(1), height];
  }
  const slideProgress = Math.min(s - landTime, yaBoLunBeats.glideSec) / yaBoLunBeats.glideSec;
  return mixVec3(landFoot, standFoot, 1 - (1 - slideProgress) * (1 - slideProgress));
};
/** 她的脚底（编排的钟） */
export const yaBoLunPos = (t: number): V3 => positionAtElapsed(t - actStart);
if (Math.hypot(...yaBoLunPos(actStart).map((x, i) => x - act5StartPos[i]!)) > 1e-6) throw new Error('击败：本幕开头她不在第 4 幕末停的 第五幕起位（齐放拍.ts）');

/** 撒出来的东西（第 5 幕画面用同一份：角色/史蒂夫掉落轨迹.ts，种子 掉落种子，停下的地方同第六版）。她落地后的脚底离每一件（停在地上的位置）都要有 离物 格以上 */
export const dropSeed = 3;
const itemClear = 1.2;
{
  const drops = deathDropTrack(steveFoot, steveDropCount, dropSeed, { 眼高: eyeHeight }).map((x) => x.lane[x.lane.length - 1]!);
  for (let k = 0; k <= 10; k++) {
    const p = yaBoLunPos(landSec + (yaBoLunBeats.glideSec * k) / 10);
    const nearDist = Math.min(...drops.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1])));
    if (nearDist < itemClear) throw new Error(`击败：她落地滑停时离地上的东西只有 ${nearDist.toFixed(2)} 格（击败拍.ts 的 站平）`);
  }
}
