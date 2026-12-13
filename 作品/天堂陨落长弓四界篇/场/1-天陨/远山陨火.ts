// 林地看见的是云层下方烧蚀的岛块。用实地岩量决定头部大小，同一断片的碎屑保留相近速度。
// 远山之后只留消失在山脊后的焰头，不另造近地撞击。位置与主镜使用同一林地局部系。
import { mulberry32,smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import type { Wake } from './气焰.tsx';
import { faces,islandBoxes } from './天境方块.ts';
import { novaBearing } from './耀变.ts';

type Ember={base:V3;velocity:V3;at:number;span:number;radius:number;seed:number};

function debris(){
  const source=islandBoxes();
  const mass=new Map<number,number>();
  for(let n=0;n<source.length;n+=8){
    if(source[n+7])continue;
    const kind=faces[source[n+6]].kind;
    if(kind!==1&&kind!==2)continue;
    const key=Math.floor(source[n]/16)*4096+Math.floor(source[n+2]/16);
    const volume=source[n+3]*source[n+4]*source[n+5];
    mass.set(key,(mass.get(key)??0)+volume);
  }
  const random=mulberry32(512671);
  const streams=new Map<number,{d:number;angle:number;at:number;fall:number;drift:number}>();
  const out:Ember[]=[];
  for(const [key,volume] of mass){
    const x=Math.round(key/4096),z=key-x*4096;
    const region=Math.floor(x/2)*4096+Math.floor(z/2);
    let jet=streams.get(region);
    if(!jet){
      // 环扇内按实际面积分配。远处视角更密，每一簇占据的角度却更窄。
      jet={d:Math.sqrt(1510**2+random()*(8950**2-1510**2)),angle:-1.66+2.12*random(),
        at:4.43+5.5*random(),fall:357+244*random(),drift:(random()-.5)*1.36};
      streams.set(region,jet);
    }
    const d=jet.d+(random()-.5)*192;
    const yaw=jet.angle+(random()-.5)*142/d;
    const east=Math.sin(yaw),south=Math.cos(yaw);
    const fall=jet.fall*(.86+.28*random());
    const cross=fall*(jet.drift+.18*(random()-.5));
    const outward=fall*(random()-.5)*.45;
    const seed=random();
    // 东侧高脊把低空航段遮得更早，保留这一翼在云下尚未离开山脊的高段。
    const ridge=smoothstep(-.55,-.09,yaw);
    const horizon=-66-Math.max(0,d-1740)*(.082+.037*seed-.042*ridge);
    out.push({
      base:[190+east*d,horizon,-265+south*d],
      velocity:[east*outward+south*cross,-fall,south*outward-east*cross],
      at:jet.at+(random()-.5)*.59,span:1.07+.000092*d+1.11*random()+.87*ridge,
      radius:.82+.53*Math.cbrt(volume),seed,
    });
  }
  return out;
}
let all:Ember[]|undefined;

// 同方向按比例收进远裁面，头尾、半径一起缩，屏幕长度和视差不变。仍让山体深度挡住焰头。
export function ridgeWakes(sec:number,eye:V3,wakes:Wake[],rays:GlowItem[]){
  all??=debris();
  const [ex,ey,ez]=eye;
  for(const {base,velocity,at,span,radius,seed} of all){
    // 惯性较大的断片穿过低空，入镜时首批已经抵近山脊。分组只依赖原有岩量和固定种子。
    const descends=radius*(1.25-.5*seed)>8.25;
    const t=sec-at+(descends?.42*(.45+seed)*(1-smoothstep(4.6,5.38,at)):0);
    if(t< -span||t>(descends?1.29:.23))continue;
    const [vx,vy,vz]=velocity;
    const x=base[0]+vx*t-ex,y=base[1]+vy*t-16*t*t-ey,z=base[2]+vz*t-ez;
    const distance=Math.hypot(x,y,z);
    const sun=(novaBearing[0]*x+novaBearing[1]*y+novaBearing[2]*z)/distance;
    const shade=1-smoothstep(.93,.988,sun)*smoothstep(5.15,6.87,sec);
    const veil=Math.exp(-.000127*distance);
    const fadeOut=descends?smoothstep(.92,1.29,t):smoothstep(-.04,.23,t);
    const burn=smoothstep(-span,-span+.32,t)*(1-fadeOut);
    const fade=1-smoothstep(7.42+seed*.62,8.91+.17*seed,sec);
    const light=burn*fade*veil*shade;
    if(light<.007)continue;
    // 雾中远坡仍写深度。低空末段沿视线等比压至谷后，让实景山脊遮住焰头，保留原角宽。
    const low=descends?smoothstep(.034,.092,-y/distance):0;
    const distant=distance<=2210?distance:2210+1050*(1-Math.exp(-(distance-2210)/1050));
    const scale=(distant-low*Math.max(0,distant-1210-180*seed))/distance;
    const head:V3=[ex+x*scale,ey+y*scale,ez+z*scale];
    const life=(.062+radius*.011+.071*seed)*(1-.29*low);
    const lag=life*scale;
    const end:V3=[head[0]-vx*lag,head[1]-(vy-32*t+16*life)*lag,head[2]-vz*lag];
    const size=radius*scale;
    const flare=light*(.75+.25*Math.sin(11*sec+seed*71)**2);
    wakes.push({head,end,width:size*(2.7-.68*low),seed,heat:.69+.31*seed,opacity:light*(.87-.17*low)});
    rays.push({a:head,w:size*3.23,color:[1.26,.14,.036],alpha:flare*(.26-.11*low)},
      {a:head,w:size*1.21,color:[3.47,1.01,.25],alpha:flare*1.78,hot:.31});
  }
  return all.length;
}
