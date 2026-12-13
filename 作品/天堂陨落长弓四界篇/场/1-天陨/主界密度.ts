// 每帧先以实际相机裁切污染区，再分配同规格光箭。投影靠得太近的箭合束，束重保留原数量。
// 统计与画面均调用 planRain。位置按命中表与星图地貌给定，镜头变化不会重新随机散点。
import * as T from 'three';
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { fovToLens } from '@engine/core/机位.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { clamp01, deg, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { scanLens, terrainScale } from './星图机位.ts';
import { areaSamples, attackArea, distantPoint, horizon, type Belt, type Belts } from './远域星雨.ts';

type Point={x:number;y:number;z:number};
type Node={site:Belt;center:Point;points:Point[];rays:Ray[]};
type Ray={base:Point;dx:number;dz:number;rise:number;extent:number;phase:number;window:number};
type Visible={node:Node;available:Ray[];count:number;fraction:number;priority:number;depth:number;fade:number};
type Beam={head:V3;tail:V3;hue:number;mass:number;opacity:number};
export type RainFrame={area:number;expected:number;allocated:number;visible:number;bundled:number;beams:Beam[];regions:number};
const sampleCount=48;
const ratio=16/9;

export function skyField(belts:Belts,heightAt:(x:number,z:number)=>number){
  const onMap=({x,z}:{x:number;z:number}):Point=>({x,y:heightAt(x,z),z});
  return belts.cells.map((site):Node=>{
    const center=onMap(distantPoint(site.x,site.z));
    const points=areaSamples(site,sampleCount).map(onMap);
    const seed=mulberry32(Math.floor(site.seed*104729)+37);
    // 每团第一束固定在中心，其余束在同一片污染轮廓内。分辨率不足的部分不丢弃，合入已有束。
    const rays:Ray[]=[];
    for(let i=0;i<Math.min(points.length,site.stars);i++){
      const base=i===0?center:points[(i*29)%points.length];
      const r=Math.hypot(base.x,base.z),a=Math.atan2(base.z,base.x);
      const lean=(seed()-.5)*.28+.083*Math.sin(3*a+.7),veer=(seed()-.5)*.21;
      const dx=.096+veer*Math.cos(a)-lean*Math.sin(a);
      const dz=-.055+veer*Math.sin(a)+lean*Math.cos(a);
      const phase=.83+.29*seed();
      const rise=(382+.31*r)*(.018+1.41*seed()**1.73);
      const extent=(158+.033*r)*(.37+1.56*seed()**1.56);
      const window=.12+.83*((phase*39.8)%1);
      rays.push({base,dx,dz,rise,extent,phase,window});
    }
    return {site,center,points,rays};
  });
}

// clip.w 为相机纵深。远区只在投影后收远平面，与雷达地貌使用同样的视锥宽度和滚转。
export function chartProjection(sec:number){
  const {eye,target,fov,roll}=scanLens(sec);
  const cam=placeCamera(new T.PerspectiveCamera(),{pos:gameToScene(eye),tgt:gameToScene(target),
    lens:fovToLens(fov,ratio),roll:deg(roll)},ratio,{near:.075,far:5200});
  const m=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).elements;
  const depth=(x:number,y:number,z:number)=>m[3]*x+m[7]*y+m[11]*z+m[15];
  function onScreen(x:number,y:number,z:number){
    const w=depth(x,y,z);
    return w>.075&&Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])<w&&Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])<w;
  }
  // 远区是穿云光迹的雷达投影，按视锥侧面裁出可见高度。近区的实体与落点时钟不参与这个裁切。
  const availableHeight=(x:number,y:number,z:number,dx:number,dz:number)=>{
    const w=depth(x,y,z),slope=m[3]*dx+m[7]+m[11]*dz;
    let h=slope<0?(w-96)/-slope:Infinity;
    for(const i of [0,1]){
      const q=m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12];
      const v=m[i]*dx+m[i+4]+m[i+8]*dz;
      if(v>slope)h=Math.min(h,(w-q)/(v-slope));
      if(-v>slope)h=Math.min(h,(w+q)/(-v-slope));
    }
    return Math.max(0,h);
  };
  return {depth,onScreen,availableHeight,focal:540*cam.projectionMatrix.elements[5]};
}

// 与地貌着色器共用显影曲线。区块进入视锥并且越过扫描前沿后才参与面积分配。
function fieldGain(range:number,t:number,reveal:number){
  const plane=smoothstep(960,1660,range),visible=lerp(1-reveal,1-smoothstep(1.43,1.87,t),plane);
  const wake=smoothstep(0,.43,t),wave=Math.log2(1+range/540)/9.32;
  return visible*(1-smoothstep(.10+1.18*wake,.31+1.18*wake,wave))
    *(1-smoothstep(.78,1,range/horizon))*(1-.85*smoothstep(68000,270000,range));
}

export function planRain(field:Node[],sec:number,beat:number,reveal:number,gain:number):RainFrame{
  const result:RainFrame={area:0,expected:0,allocated:0,visible:0,bundled:0,beams:[],regions:0};
  if(beat>=1.87||gain<=.001)return result;
  const view=chartProjection(sec),relief=terrainScale(sec);
  const inView=(p:Point)=>view.onScreen(p.x,p.y*relief,p.z);
  const selected:Visible[]=[];
  let assigned=0;
  for(const node of field){
    const {site,center,points,rays}=node;
    const range=Math.hypot(center.x,center.z);
    const fade=fieldGain(range,beat,reveal)*gain;
    if(fade<.001)continue;
    const depth=view.depth(center.x,center.y*relief,center.z);
    if(depth< -2*site.radius-1500)continue;
    let seen=0;
    for(const p of points)if(inView(p))seen++;
    if(!seen)continue;
    const fraction=seen/points.length;
    result.area+=fraction*site.area;
    const quota=site.stars*fraction,count=Math.floor(quota);
    const available=rays.filter(r=>inView(r.base));
    // 感染地边缘可能只剩一小片在画内。落点仍从这一片的等面积样本中取，不能拿后排别处的光凑数。
    if(!available.length)available.push({...rays[0],base:points.find(inView)!});
    selected.push({node,available,count,fraction,priority:quota-count,depth,fade});
    assigned+=count;
  }
  result.regions=selected.length;
  result.expected=Math.round(result.area/attackArea);
  // 对局部入画的区块统一按小数余量补齐，不能对每个只露一角的区块各进一支。
  const spill=selected.filter(p=>p.priority>0).sort((a,b)=>b.priority-a.priority);
  for(let n=0;n<result.expected-assigned;n++)spill[n].count++;

  for(const {node,available,count,fraction,depth,fade} of selected){
    if(!count)continue;
    result.allocated+=count;
    // 1080p 基准下，横向每约六像素允许分出一条。镜头推进后同一块地自然回到逐支显示。
    const radius=node.site.radius*view.focal/Math.max(176,depth);
    const budget=Math.min(count,Math.max(1,Math.round(2*radius*Math.sqrt(fraction)/5.85)));
    const visible:{head:V3;tail:V3}[]=[];
    for(const ray of available){
      if(visible.length===budget)break;
      const {base,dx,dz,rise,extent,phase,window}=ray;
      const reading=52+rise*(.052+.948*clamp01(1-beat/(1.93*phase)));
      const cap=view.availableHeight(base.x,base.y*relief,base.z,dx,dz);
      // 光束保持原方向。视线只掠过下部时在这段内采光，靠近屏幕边缘时连续收短。
      if(cap<.01)continue;
      const h=reading/Math.pow(1+(reading/(cap*window))**3,1/3);
      const head:V3=[base.x+h*dx,base.y*relief+h,base.z+h*dz];
      if(!view.onScreen(...head)||view.depth(...head)<134)continue;
      // 尾迹在取景框外自然裁切。若强行折回上边缘，会在地平线形成齐头的光墙。
      const length=Math.min(extent,cap*1.5-h);
      const tail:V3=[head[0]+dx*length,head[1]+length,head[2]+dz*length];
      if(view.depth(...tail)<96)continue;
      visible.push({head,tail});
    }
    if(!visible.length)continue;
    result.visible+=count;
    const k=visible.length;
    result.bundled+=count-k;
    for(let i=0;i<k;i++){
      const mass=Math.floor((i+1)*count/k)-Math.floor(i*count/k);
      result.beams.push({...visible[i],hue:node.site.hue,mass,opacity:fade});
    }
  }
  return result;
}
