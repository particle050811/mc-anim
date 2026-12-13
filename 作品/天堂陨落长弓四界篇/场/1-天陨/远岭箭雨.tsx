// 12-13 四-7、四-8，低机位要从林冠和远山之间看到同一场星雨。
// 近场由原命中表控制。远岭只投射雾中的来光，不生成地表破口、碎块或另一轮命中。
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { shots, type Realm } from './地形.ts';
import { scars,scarContains } from './地壳.ts';
import { areaSamples, attackArea, distantBelts, distantPoint } from './远域星雨.ts';

type Land='earth'|'nether';
type Stream={x:number;z:number;area:number;at:number;speed:number;drift:number;lean:number;span:number;seed:number;hue:number};
type Passage={head:V3;tail:V3;area:number;depth:number;width:number;gain:number;hue:number};
const colors:Rgb[]=[[.24,1.21,2.83],[.81,.51,2.78],[.14,1.83,1.71],[2.43,1.35,.40],[.45,.78,2.86]];
const pearl:Rgb=[2.92,3.43,3.72];
const fields:Partial<Record<Land,Stream[]>>={};

function sources(realm:Land){
  const forest=realm==='earth';
  const random=mulberry32(forest?41039:68021);
  const list:Stream[]=[];
  function add(x:number,z:number,area:number){
    const d=Math.hypot(x,z);
    const seed=random();
    const angle=Math.atan2(z,x);
    // 同一侧的斜光大致同向，给各处独立的到达时刻。不同景深仍有相对运动。
    const drift=.28+.19*Math.sin(angle*2.6)+.52*(random()-.42);
    const lean=(random()-.6)*.27;
    const speed=forest?1720+890*random():74+68*random();
    const span=forest?690+1010*random():27+37*random();
    const at=forest?-.09+2.57*random():.19+2.48*random();
    const hue=Math.floor(random()*colors.length);
    if(d>(forest?990:505)&&d<=(forest?6630:3950))
      list.push({x,z,area,at,speed,span,drift,lean,seed,hue});
  }
  if(forest){
    // 直接取主界星图第一圈。每个样本占一个实测平均主坑面积。
    for(const site of distantBelts().cells){
      if(site.level||Math.hypot(site.x,site.z)>7400)continue;
      const points=site.stars===1?[distantPoint(site.x,site.z)]:areaSamples(site,site.stars);
      for(const {x,z} of points)add(x,z,attackArea);
    }
  }else{
    // 下界近景是六个实测大坑。只在视距外按其 4×4 格掩模和间距外推，整组旋转使分布不沿网格排队。
    const group=scars('nether').map(site=>{
      let area=0;
      for(let z=Math.floor((site.z-site.r)/4)*4;z<=site.z+site.r;z+=4)
        for(let x=Math.floor((site.x-site.r)/4)*4;x<=site.x+site.r;x+=4)
          if(scarContains('nether',site,x,z))area+=16;
      return {...site,area};
    });
    const pitch=2*Math.ceil(Math.max(...group.map(s=>Math.hypot(s.x,s.z)+s.r))/16)*16;
    for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){
      if(!i&&!j)continue;
      const a=random()*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      for(const p of group)add(i*pitch+p.x*c-p.z*s,j*pitch+p.z*c+p.x*s,p.area);
    }
  }
  return list;
}

// 投影用真实来向。远处同一条线的头、尾和宽度一起收进相机远裁面。
// 下界只显示岩顶和熔岩海之间的空腔，用远雾后的纵深分层，保留近处真实岩壁的遮挡。
export function ridgePassages(realm:Land,sec:number){
  const forest=realm==='earth';
  const field=fields[realm]??=sources(realm);
  const sceneGain=forest?smoothstep(-.15,.025,sec)*(1-smoothstep(1.45,1.87,sec)):
    smoothstep(.31,.70,sec)*(1-smoothstep(1.83,2.34,sec));
  const result:Passage[]=[];
  if(sceneGain<=0)return result;
  const {eye:[ex,ey,ez],target:[tx,ty,tz]}=shots(realm,sec);
  const dx=tx-ex,dy=ty-ey,dz=tz-ez,norm=Math.hypot(dx,dy,dz);
  for(const p of field){
    const x=p.x-ex,z=p.z-ez,d=Math.hypot(x,z);
    const cos=x/d,sin=z/d;
    if((cos*dx+sin*dz)/norm<.23)continue;
    const r=forest?d:57+108*(d-490)/3460;
    const y=(p.at-sec)*p.speed;
    const ceiling=forest?d*.99:61;
    const strength=sceneGain*(1-smoothstep(ceiling*.77,ceiling,y))*
      smoothstep(-p.span*.79,-p.span*.12,y);
    if(strength<.001)continue;
    const h=Math.max(forest?67:1.6,y);
    const end=Math.min(y+p.span,forest?1.19*r:ceiling);
    if(end<=h+.01)continue;
    const vx=cos*p.lean-sin*p.drift,vz=sin*p.lean+cos*p.drift;
    const depth=(r*(cos*dx+sin*dz)+(h-ey)*dy)/norm;
    if(depth<.33*r)continue;
    const compress=forest?Math.min(.97,391/Math.hypot(r+Math.abs(end)*.32,end-ey)):1;
    const point=(height:number):V3=>[ex+compress*(r*cos+height*vx),ey+compress*(height-ey),ez+compress*(r*sin+height*vz)];
    const head=point(h),tail=point(end);
    const width=compress*(forest?2.28+.48*p.seed+.00040*d:.091+.051*p.seed);
    const veil=forest?1-.52*smoothstep(1350,6630,d):1-.47*smoothstep(900,3950,d);
    const gain=strength*veil*(.78+.59*p.seed);
    result.push({head,tail,width,gain,hue:p.hue,depth:d,area:p.area});
  }
  return result;
}

export function RidgeRain({realm,sec}:{realm:Realm;sec:number}){
  if((realm!=='earth'&&realm!=='nether')||sec<=-.15||sec>=2.34)return null;
  const items:GlowItem[]=[];
  for(const {head,tail,width,gain,hue} of ridgePassages(realm,sec)){
    const color=colors[hue];
    items.push({a:head,w:width*2.85,color:pearl,alpha:1.65*gain,hot:.43},
      {a:head,w:width*7.8,color,alpha:.28*gain});
    let a=head;
    for(let j=1;j<=7;j++){
      const t=j/7;
      const b:V3=[head[0]+(tail[0]-head[0])*t,head[1]+(tail[1]-head[1])*t,head[2]+(tail[2]-head[2])*t];
      const fade=gain*(1.07-t)**1.35;
      const w=width*(1.25-.64*t);
      items.push({a,b,w:w*3.4,color,alpha:.24*fade},{a,b,w,color,alpha:1.51*fade,hot:.14});
      if(j<5)items.push({a,b,w:w*.52,color:pearl,alpha:1.64*fade});
      a=b;
    }
  }
  return items.length?<GlowQuads items={items} renderOrder={8} nearFade={[2,12]}/>:null;
}
