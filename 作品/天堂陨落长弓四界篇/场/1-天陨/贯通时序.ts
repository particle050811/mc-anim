// 主世界地表以下至下界岩顶是一段连续的虚空。共用同一竖轴、同一场时钟，切段只平移坐标。
// 数值为影片时间参数，沿用原作的近地高速摄影时标，单位格、秒。
import { hermite } from '@engine/core/数学.ts';
import timeline from './时间线.ts';
import { roofHeight } from './穹顶岩层.ts';

const events = timeline.events;
const since = (a: number, b: number) => Math.round((a - b) * 60) / 60;
export const forestHit = since(events.forestImpact.sec, events.earth.sec);
export const forestCut = since(events.roof.sec, events.earth.sec);
export const roofLead = since(events.nether.sec, events.roof.sec);
export const roofHit = since(events.breach.sec, events.nether.sec);
export const lavaHit = since(events.lavaImpact.sec, events.nether.sec);
export const stageDelta = since(events.nether.sec, events.earth.sec);

const speed = 340;
const entry = 104;
const bedrock = 174; // 实地表 y=110，下界面 y=-64。
const exitAt = forestHit + bedrock / speed;
const drift = stageDelta + roofHit - exitAt;
export const planeShift = roofHeight + bedrock + (speed + entry) * drift / 2;

// 两段的头尾位置、切线都相同。穿过天花板后放慢，在洞内交代地形再进入穿冠的近景时标。
const neck = lavaHit - 8.91 / speed;
const cruise = 12;
const shoulder = .005;
const throat = (left: number) => 8.91 + cruise * left - (speed - cruise) * shoulder * Math.expm1(-left / shoulder);
export function netherHeight(sec: number) {
  if (sec < roofHit) {
    const left = roofHit - sec;
    if (left >= drift) return planeShift + inRock(sec + stageDelta);
    return roofHeight + left * (entry + (speed - entry) * left / (2 * drift));
  }
  if (sec < 0) return hermite(roofHeight, entry * roofHit, throat(neck), cruise * roofHit, 1 - sec / roofHit);
  if (sec < neck) return throat(neck - sec);
  return (lavaHit - sec) * speed;
}
// 白闪时短暂停在冲击面，接着跟随地层撕开加速；到原始基岩底仍是同一时刻、同一切线。
function inRock(sec: number) {
  const t = sec - forestHit;
  if (t <= 0) return -t * speed;
  const stop = .001;
  const held = -stop * Math.expm1(-t / stop);
  const phase = (t - held) / (exitAt - forestHit - stop);
  return -speed * (held + (t - held) * phase**3 * (4 - 3*phase));
}
export const forestHeight = (sec: number) => sec <= exitAt
  ? inRock(sec) : netherHeight(sec - stageDelta) - planeShift;

// 真正离开基岩厚层后，才允许下表面的蒸汽、灼滴和火星喷出。
export function roofDepthTime(depth: number) {
  let lo = 0, hi = -roofHit;
  for (let k = 0; k < 32; k++) {
    const mid = (lo + hi) * .5;
    if (roofHeight - netherHeight(roofHit + mid) < depth) lo = mid;
    else hi = mid;
  }
  return depth > 0 ? hi : 0;
}
export const undersideDelay = roofDepthTime(20);
