// 十片外围感染地各有一支。中心由主界星图的主星沿原运动进入林地，避免重复生成。
// 地表、开孔和撞击都用实景的秒数，慢放只影响相机。
import type { V3 } from '@engine/core/坐标.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { smoothstep } from '@engine/core/数学.ts';
import { scars } from './地壳.ts';
import { pillarDuration } from './星图机位.ts';

export const colors:Rgb[]=[[1.93,.76,.084],[.062,.86,1.81],[.52,.19,1.86],[1.71,.192,1.03],[.089,.412,1.92],
  [.14,1.45,.69],[.93,.35,1.64],[.034,.94,1.83],[.29,.33,1.91],[2.02,.39,.049],[.11,1.26,1.63]];

export const earthLights=scars('earth').slice(1).map((site,i)=>{
  const at=site.at+pillarDuration,fall=.155;
  return {x:site.x,y:site.y,z:site.z,at,start:at-fall,fall,hold:.42,height:387,tint:colors[i+1],phase:(i+1)*2.399963};
});
export type Glint=typeof earthLights[number];
export const contactTime=(p:Glint)=>p.at-pillarDuration;
export const columnHeight=(p:Glint,t:number)=>t>=p.at-1e-8?0:p.height*(1-Math.min(1,Math.max(0,(t-p.start)/p.fall))**1.35);
export const columnPower=(p:Glint,t:number)=>smoothstep(p.start,p.start+.028,t)*(1-smoothstep(p.at+p.hold*.29,p.at+p.hold,t));

// 高空在一束内收拢。距柱光交接尚有数帧时横向速度已归零，接触时头部恰好抵达采样格顶。
export function incomingStar(p:Glint,sec:number):V3{
  const h=Math.max(0,p.start-sec);
  const rise=(658+88*Math.sin(p.phase*3.9))*h*h/(h+.07);
  const fan=rise*(.81+.49*Math.sin(p.phase*19));
  const angle=Math.atan2(p.z,p.x)+.48*Math.sin(p.phase*4)+.34*h;
  const k=smoothstep(.05,.31,h)*fan;
  return [p.x+k*Math.cos(angle),p.y+columnHeight(p,sec)+rise,p.z+k*Math.sin(angle)];
}
export const entryPower=(p:Glint,t:number)=>1-smoothstep(p.start,p.start+.028,t);
