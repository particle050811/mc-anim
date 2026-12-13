// 12 月 13 日，极高空先看两秒，再从原本的起势接入俯冲。外岛始终以段首为零。
import timeline from './时间线.ts';

export const hoverSec=2;
export const orbitLead=timeline.events.endIsland.sec-timeline.events.rings.sec-hoverSec;
export const orbitTime=(sec:number)=>sec-hoverSec;

// 主箭原快门在首点外夹定。反推首点切线并向高空平顺延长，所有光头用同一个位置。
export function arrivalHeight(sec:number,track:(t:number)=>number){
  const dt=-orbitLead-sec;
  if(dt<=1e-8)return track(sec);
  const origin=track(-orbitLead);
  const rate=(origin-track(.0001-orbitLead))*10000;
  return origin+rate*(.53*dt-.47*.54*Math.expm1(-dt/.54));
}

// 近轴的余辉取 0.2 毫秒。由末段匀加速时钟的剩余高度反解速度，画幅裁剪交给相机。
export function afterglowLength(height:number){
  const speed=Math.sqrt(Math.max(80e6**2,120e6**2-2*(40e6/.0127)*Math.max(0,height)));
  return speed*.0002;
}
