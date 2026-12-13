// 远区是维度尺度的分布推演。把发光带和上空星雨绑到同一组区块，光迹离地前已经隐入云层。
// 近区保留原来的十一片菌床，只用 earthLights 的坐标和抵达秒数，命中后交给实地挖除。
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { Glint } from './林地落点.ts';

import { earthLights, forestDrills } from './地壳.ts';

type Belt={x:number;z:number;radius:number;hue:number;area:number;stars:number};
const tau=2*Math.PI;
const half=30;
export const beltWidth=2*half;
export const basePitch=420;
export const horizon=basePitch*half*3**3;
export const attackArea=(()=>{
  let n=0;
  forestDrills.eachColumn(()=>{n++;});
  return n*forestDrills.step**2/earthLights.length;
})();

// 四圈相邻方格边长比为 3，外圈让出完整内圈，计数不重叠。
// 径向三瓣和七瓣微扰的均方系数恰为 1，着色器轮廓面积仍为 πr²。
export const shapeNorm=Math.sqrt(1+(.093**2+.056**2)/2);
// 依次平移整行和整列，总面积不变。林地安全区与地平线外缘保持原坐标。
// 雷达逐像素反求格号，光迹的目标列正向计算，避免地面花纹与头顶的星雨漂移。
function meander(v:number,phase:number){
  const d=Math.abs(v);
  const k=smoothstep(1030,2110,d)*(1-smoothstep(10300,12550,d));
  return k*(357*Math.sin(v*.00156+phase)+161*Math.sin(v*.00461-phase)+41*Math.sin(v*.0129));
}
export function distantPoint(u:number,v:number){
  const z=v+meander(u,1.71);
  const x=u+meander(z,.18);
  return {x,z};
}
export function distantBelts(){
  const random=mulberry32(287011);
  const cells:Belt[]=[];
  const samples=new Float32Array(4*4*beltWidth**2);
  let area=0,stars=0;
  for(let k=0;k<4;k++){
    const pitch=basePitch*3**k;
    for(let j=-half;j<half;j++)for(let i=-half;i<half;i++){
      if(k>0&&Math.max(Math.abs(i+.5),Math.abs(j+.5))<half/3)continue;
      const x=(i+.5+.208*(random()-.5))*pitch;
      const z=(j+.5+.208*(random()-.5))*pitch;
      const radius=(.139+.20*random()**.77)*pitch;
      const range=Math.hypot(x,z);
      if(range-radius*1.15<976||range+radius*1.15>horizon||random()>.81)continue;
      const hue=Math.floor(random()*5);
      const occupied=Math.PI*radius**2;
      area+=occupied;
      const count=Math.round(area/attackArea)-stars;
      stars+=count;
      cells.push({x,z,radius,hue,area:occupied,stars:count});
      samples.set([x,z,radius,hue],4*((j+half+k*beltWidth)*beltWidth+i+half));
    }
  }
  return {samples,cells,area,stars};
}

// 按 1080p 下的投影半径聚合，每条代表一簇。镜头接近时先展开已有束，最后才见单独的近地命中。
// 屏幕阈值连续，不随成片分辨率改变星雨的时刻和轨道。
export function clusterBudget(radiusPx:number){
  return 1+.49*radiusPx+.014*radiusPx**2;
}
export function distantShower(belts:ReturnType<typeof distantBelts>){
  const counts=belts.cells.map(p=>{
    const depth=Math.max(730,Math.hypot(p.x,p.z)-4560);
    return Math.min(p.stars,Math.ceil(clusterBudget(1170*p.radius/depth)));
  });
  const count=counts.reduce((a,b)=>a+b,0);
  const random=mulberry32(770331);
  const flights=new Float32Array(4*count),motion=new Float32Array(4*count),groups=new Float32Array(4*count);
  let i=0;
  for(const [index,p] of belts.cells.entries()){
    const center=distantPoint(p.x,p.z);
    const range=Math.hypot(center.x,center.z);
    const lane=.5+.5*Math.sin(p.z*.00061+p.x*.00049+p.hue);
    const total=counts[index];
    for(let j=0;j<total;j++){
      const angle=random()*tau,r=p.radius*.83*Math.sqrt(random());
      const {x,z}=distantPoint(p.x+Math.cos(angle)*r,p.z+Math.sin(angle)*r);
      const end=.025+1.64*random()+.17*lane;
      flights.set([x,z,end,820+.23*range],4*i);
      motion.set([random(),random(),random(),p.hue],4*i);
      groups.set([j,total,p.radius,p.stars],4*i);
      i++;
    }
  }
  return {flights,motion,groups,count};
}

// 最后一段始终竖落。早期的扇形横移在柱光亮起前收住，速度在接缝处连续。
export function incomingStar(p:Glint,sec:number):V3{
  const left=p.start-sec,r=Math.hypot(p.x,p.z);
  const h=Math.max(0,left);
  const rise=(480+227*p.weight+188*Math.sin(p.phase*3.9))*h*h/(h+.07);
  const fan=rise*(1.53+1.07*Math.sin(p.phase*19));
  const angle=Math.atan2(p.z,p.x)+.64*Math.sin(p.phase*4)+.37*h;
  const fall=Math.min(1,Math.max(0,-left/p.fall));
  const k=smoothstep(0,.16,h)*fan*(.77+.36*smoothstep(420,830,r));
  return [p.x+k*Math.cos(angle),p.y+.3+p.height*(1-fall**1.35)+rise,p.z+k*Math.sin(angle)];
}
export function entryPower(p:Glint,sec:number){
  const early=p.major?2.2:.43+1.56*(.5+.5*Math.cos(p.phase*9.13))**1.28;
  return smoothstep(p.start-early,p.start-early+.15,sec)*(1-smoothstep(p.start,p.start+.028,sec));
}
