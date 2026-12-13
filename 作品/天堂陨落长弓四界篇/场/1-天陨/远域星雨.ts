// 地表与光迹使用同一份区块。存档外按主世界十一处不规则贯穿面积的平均值推算大箭数量。
// 镜头内数量在本帧投影后计算，低于分辨率的多支箭才合成一束。
import { clamp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { earthStrikeAreas } from './地壳.ts';

const footprints=earthStrikeAreas();
export const attackArea=footprints.reduce((sum,area)=>sum+area,0)/footprints.length;
const half=18;
export const beltWidth=half*2;
export const basePitch=700;
export const horizon=basePitch*half*3**3;
const tau=Math.PI*2;

// 依次平移整行和整列，保持面积。林地安全区与地平线外缘保持原坐标。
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

// 三瓣与七瓣的均方和归一化，地表轮廓的实际面积为 πr²。
export const shapeNorm=Math.sqrt(1+(.093**2+.056**2)/2);
export function outline(angle:number,hue:number){
  return (1+.093*Math.sin(3*angle+hue)+.056*Math.cos(7*angle-hue))/shapeNorm;
}

export type Belt={x:number;z:number;radius:number;hue:number;area:number;stars:number;level:number;seed:number};
export function distantBelts(){
  const random=mulberry32(287011);
  const cells:Belt[]=[];
  const samples=new Float32Array(4*4*beltWidth**2);
  let area=0,stars=0;
  for(let k=0;k<4;k++){
    const pitch=basePitch*3**k;
    // 外圈让出整个内圈。边缘扰动和中心抖动后仍在单元内，避免跨圈重复计数。
    const limit=Math.floor(Math.PI*(pitch*.343)**2/attackArea);
    for(let j=-half;j<half;j++)for(let i=-half;i<half;i++){
      if(k>0&&Math.max(Math.abs(i+.5),Math.abs(j+.5))<half/3)continue;
      const x=(i+.5+.208*(random()-.5))*pitch;
      const z=(j+.5+.208*(random()-.5))*pitch;
      const radius=(.139+.20*random()**.77)*pitch;
      const r=Math.hypot(x,z);
      const allowance=Math.min(.343*pitch,(r-1000)/1.15,(horizon-r)/1.15);
      if(allowance<=0||random()>.81)continue;
      const max=Math.min(limit,Math.floor(Math.PI*allowance**2/attackArea));
      if(max<1)continue;
      // 最小的一团也对应一支。大片按整数个实地足迹平铺，再把取整后的外轮廓回填到雷达。
      const count=clamp(Math.round(Math.PI*radius**2/attackArea),1,max);
      const occupied=count*attackArea;
      const actual=Math.sqrt(occupied/Math.PI);
      const hue=Math.floor(random()*5);
      cells.push({x,z,radius:actual,hue,area:occupied,stars:count,level:k,seed:random()});
      area+=occupied;
      stars+=count;
      samples.set([x,z,actual,hue],4*((j+half+k*beltWidth)*beltWidth+i+half));
    }
  }
  return {samples,cells,area,stars};
}
export type Belts=ReturnType<typeof distantBelts>;

// 极坐标拒绝采样补偿瓣状边缘。下面的每个采样都代表相同的平面面积。
export function groundSample(site:Belt,a:number,t:number){
  const angle=tau*a;
  const scale=site.radius*outline(angle,site.hue)*Math.sqrt(t);
  return distantPoint(site.x+Math.cos(angle)*scale,site.z+Math.sin(angle)*scale);
}

export function areaSamples(site:Belt,n:number){
  const random=mulberry32(Math.floor(site.seed*2147483647));
  const points:{x:number;z:number}[]=[];
  for(let j=0;j<n;j++){
    let angle=0;
    do angle=random();while(random()>(outline(tau*angle,site.hue)/1.15)**2);
    const t=(j+random())/n;
    points.push(groundSample(site,angle,t));
  }
  return points;
}
