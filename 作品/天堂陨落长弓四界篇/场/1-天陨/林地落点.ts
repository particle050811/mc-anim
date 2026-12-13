// 局部坐标相对林地中央格顶。星图的流光、地面的贯穿和片尾余烬共用这张落点表。
import { lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { outerSites } from './扩散雨点.ts';
import { pillarDuration } from './星图机位.ts';

type Location={x:number;y:number;z:number;r:number;at:number};
export type Glint={x:number; y:number; z:number; start:number; fall:number; hold:number; height:number; weight:number; tint:Rgb; phase:number; major:boolean};
export const colors:Rgb[]=[[1.93,.76,.084],[.062,.86,1.81],[.52,.19,1.86],[1.71,.192,1.03],[.089,.412,1.92],
  [.14,1.45,.69],[.93,.35,1.64],[.034,.94,1.83],[.29,.33,1.91],[2.02,.39,.049],[.11,1.26,1.63]];

export function createImpacts<S extends Location>(clusters:S[], samples:(site:S)=>V3[], arrival:(x:number,z:number)=>number):Glint[]{
  const seed=mulberry32(902418);
  const points:Glint[]=[];
  const used:V3[]=[];
  // 每个光点先在原存档上选格。落在邻近大断层前沿的几支提前抵达，避免打中已经挖空的列。
  const contact=(x:number,z:number,target:number)=>Math.min(target,arrival(x,z)+pillarDuration-.034);
  const earliest=1.554;
  const begin=[0,1.69,1.56,1.79,1.98,1.64,1.53,1.99,1.42,1.46,1.63];
  for(let i=1;i<clusters.length;i++){
    const h=clusters[i];
    const emit=(x:number,y:number,z:number,major:boolean)=>{
      const spin=seed()*Math.PI*2;
      const weight=major?1.2+.47*seed():.26+.59*seed()**1.63;
      const color=colors[i];
      const shade=colors[(i+3)%colors.length];
      const tint:Rgb=major?color:[lerp(color[0],shade[0],.115),lerp(color[1],shade[1],.115),lerp(color[2],shade[2],.115)];
      const fall=major?.128+.058*seed():.071+.082*seed();
      const impact=major?h.at+pillarDuration:contact(x,z,Math.max(earliest,begin[i]-.134+seed()*.54+.065*Math.sin(x*.043+z*.027)+fall));
      const start=impact-fall;
      const hold=major?.304+.19*seed():.123+.173*seed();
      const height=(major?305:121)+seed()*(major?142:189);
      points.push({x,y,z,start,fall,hold,height,weight,tint,phase:spin,major});
      used.push([x,y,z]);
    };
    emit(h.x,h.y,h.z,true);
    const sample=samples(h);
    const goal=14+Math.round(12*seed());
    let counted=0;
    for(const [x,y,z] of sample){
      if(counted>=goal)break;
      if(Math.hypot(x,z)<245||Math.hypot(x-h.x,z-h.z)>h.r*.95)continue;
      if(used.some(p=>(p[0]-x)**2+(p[2]-z)**2<34**2))continue;
      emit(x,y,z,false);
      counted++;
    }
  }
  // 远山和两翼只画更小一档的光迹，统一取自已采样的地表列。主丘附近从始至终只有一束主光。

  const fringe=mulberry32(14812);
  const reaches=outerSites('earth');
  const halo:V3[]=[];
  for (const [x,y,z] of reaches){
    const range=Math.hypot(x,z);
    if(range<461||halo.length>=512)continue;
    if(used.some(m=>(m[0]-x)**2+(m[2]-z)**2<23**2))continue;
    if(halo.some(m=>(m[0]-x)**2+(m[2]-z)**2<29**2))continue;
    const cluster=clusters.reduce((a,b)=>Math.hypot(x-a.x,z-a.z)<Math.hypot(x-b.x,z-b.z)?a:b);
    const c=colors[clusters.indexOf(cluster)],fade=fringe();
    const ink=colors[(2+Math.floor(fringe()*colors.length))%colors.length];
    const tint:Rgb=[lerp(c[0],ink[0],.29),lerp(c[1],ink[1],.29),lerp(c[2],ink[2],.29)];
    const weight=(.055+.293*fade*fade)*(.93+.33*smoothstep(430,770,range));
    const onset=1.325+.568*fringe()+.152*Math.sin((x+z)*.006);
    const fall=.05+.083*fringe();
    const start=contact(x,z,Math.max(earliest+.13*fade,onset+fall))-fall;
    points.push({x,y,z,start,fall,hold:.081+.18*fringe(),
      height:83+255*fringe(),weight,tint,phase:fringe()*6.283,major:false});
    halo.push([x,y,z]);
  }
  return points;
}

export const contactTime=(p:Glint)=>p.start+p.fall-pillarDuration;

// 每个 4×4 格柱只记录最早的一次穿透，着色器和离线挖除都从同一张表读。
// 保留各命中点之间的岩梁，强光在两侧撕开更宽的裂缝。随后十片大断层从各自的贯穿口扩张。
const width=400,depth=400,left=-800,back=-664;
export function drillField(points:Glint[],step:number){
  const pixels=new Float32Array(width*depth*4);
  const index=(x:number,z:number)=>{
    const i=(x-left)/step,j=(z-back)/step;
    return i<0||i>=width||j<0||j>=depth?-1:4*(j*width+i);
  };
  const list=points.map(p=>{
    const clearance=Math.min(...points.map(q=>q===p?Infinity:Math.hypot(q.x-p.x,q.z-p.z)));
    const margin=Math.min(p.x+798,737-p.x,p.z+648,887-p.z);
    const radius=Math.min(.425*clearance,margin-1,p.major?27:9+17*p.weight);
    const at=contactTime(p);
    const reach=Math.ceil((radius+9)/step)*step;
    const cx=step*Math.floor(p.x/step),cz=step*Math.floor(p.z/step);
    for(let z=cz-reach;z<=cz+reach;z+=step)for(let x=cx-reach;x<=cx+reach;x+=step){
      const k=index(x,z);
      if(k<0)continue;
      const dx=x+(step-1)*.5-p.x,dz=z+(step-1)*.5-p.z;
      const angle=Math.atan2(dz,dx);
      const size=radius*(.95+.039*Math.sin(3*angle+p.phase)+.037*Math.cos(7*angle+p.phase));
      const gap=Math.hypot(dx,dz)-size;
      if(gap>7.5)continue;
      const wait=x===cx&&z===cz?0:.13*Math.max(0,1+gap/size)**1.35;
      if(pixels[k+3] && (pixels[k+2]<=0 ? gap>0||at+wait>=pixels[k] : gap>=pixels[k+2]))continue;
      pixels[k]=at+wait;
      pixels[k+1]=at;
      pixels[k+2]=gap;
      pixels[k+3]=p.y+128;
    }
    return {x:p.x,y:p.y,z:p.z,radius,at};
  });
  const arrival=(x:number,z:number)=>{
    const k=index(x,z);
    return k>=0&&pixels[k+3]&&pixels[k+2]<=0 ? pixels[k]:Infinity;
  };
  function eachColumn(add:(x:number,z:number)=>void){
    for(let j=0;j<depth;j++)for(let i=0;i<width;i++){
      const k=4*(j*width+i);
      if(pixels[k+3]&&pixels[k+2]<=0)add(left+i*step,back+j*step);
    }
  }
  return {list,pixels,width,depth,left,back,step,arrival,eachColumn};
}
