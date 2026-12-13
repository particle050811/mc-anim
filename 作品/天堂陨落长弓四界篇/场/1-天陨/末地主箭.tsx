import { lerp, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { CrownArrow, crownLength } from './星冠箭.tsx';
import { crownDetail } from './密雨.tsx';
import { arrivalHeight, afterglowLength } from './末地时钟.ts';
import { endRush, islandArrowHeight, shots } from './地形.ts';

const sea: Rgb=[.056,.73,1.83], amber: Rgb=[1.85,.69,.092], pearl: Rgb=[2.65,2.19,1.42];
const ice: Rgb=[.22,1.43,2.08];

// 同一支箭从全环一直穿到根部，实体长度固定。只有光芯宽度随视距变化。
// 尾迹沿高速摄影的同一时间映射回采，贴近时在羽片根部让开实体。
export function EndLead({sec}:{sec:number}){
  if(sec>=1.53)return null;
  const h=arrivalHeight(sec,islandArrowHeight);
  const {eye:[x,y,z],target:[tx,ty,tz],fov}=shots('end',sec);
  const distance=Math.hypot(x,y-h,z);
  const focus=1-smoothstep(45,247,distance);
  const age=sec-1.4, hold=1-smoothstep(.012,.112,age);
  // 广角拉高时补回主光在底片上的角宽，外圈仍按真实视锥分配。
  const width=Math.hypot(.058,distance*.0034)*(1+.7*endRush(sec)+.31*(1-smoothstep(-2.14,-1.75,sec)));
  const depth=lerp(.0005,.574-.145*focus,smoothstep(-3.25,-1.92,sec));
  const span=lerp(.205,.074,focus);
  const reach=arrivalHeight(sec-span,islandArrowHeight)-h;
  const behind=Math.max(crownLength,Math.min(depth*distance+.52,reach));
  // 从末地全环的负秒沿用同一个尖端和时钟。跨入外岛时不重置显隐或自转。
  const length=crownLength*crownDetail(distance,fov)*hold;
  const start=focus*length*15/16;
  const spinRate=3.86;
  const spin=.7+sec*spinRate;
  const halo:GlowItem[]=[];
  const amount=(.27+.73*smoothstep(-3.47,-2.45,sec))*hold;
  const spine=(a:number,b:number,w:number,color:Rgb,alpha:number,hot=0)=>{
    halo.push({a:[0,a,0],b:[0,b,0],w,color,alpha:amount*alpha,hot});
  };
  for(let i=0;i<10;i++){
    const s=i/10,a=lerp(start,behind,s),b=lerp(start,behind,s+.1);
    const taper=1-s;
    spine(a,b,width*(1.03+.79*taper),sea,.48*taper);
    spine(a,b,width*(.38+.29*taper),pearl,.94*taper,.24);
  }
  // 在亮核背后接一根沿同一世界竖轴延伸的衰减细尾。残留长度按真实快门算。
  // 光片两端必须都在眼前，先按镜头方向裁掉镜头背后的数公里，避免整根突然消失。
  const forward=Math.hypot(tx-x,ty-y,tz-z);
  const vertical=(y-ty)/forward;
  const depthAtHead=((x-tx)*x+(y-ty)*(y-h)+(z-tz)*z)/forward;
  const from=lerp(start,behind,.32);
  const stop=Math.min(afterglowLength(h),.945*depthAtHead/Math.max(.001,vertical));
  const solo=smoothstep(-2.50,-1.29,sec);
  if(stop>from&&solo>0){
    const project=(v:number)=>Math.max(.06,1-v*vertical/depthAtHead);
    for(let i=0;i<26;i++){
      const u=i/26;
      const a=lerp(from,stop,u),b=lerp(from,stop,u+1/26);
      const mid=.5*(a+b);
      const join=smoothstep(from,behind,mid);
      const envelope=solo*(.09+.91*join)*(1-smoothstep(.78,1.,u));
      const w=width*project(mid);
      const drift=.95+.05*Math.cos(.57*i+8.5*sec);
      spine(a,b,w*.84,sea,envelope*.23);
      spine(a,b,w*.295,ice,envelope*.88*drift,.18);
      spine(a,b,w*.153,pearl,envelope*.64*drift,.24);
    }
  }
  // 天堂之箭侧面 16×5 像素，前端两侧亮格在第 14、15 列。残光贴合原贴图的斜十字。
  const wing=spin+Math.PI/4;
  const close=smoothstep(.79,1.28,sec);
  const release=smoothstep(1.22,1.372,sec);
  for(const sign of [-1,1]){
    const turn=(s:number):V3=>{
      const angle=wing-6.2*s;
      const r=sign*width*(1.24+3.35*s+.86*Math.sin(Math.PI*s));
      return [r*Math.cos(angle),lerp(start,behind,s),-r*Math.sin(angle)];
    };
    for(let i=0;i<22;i++){
      const s=i/22;
      halo.push({a:turn(s),b:turn(s+1/22),color:sign<0?amber:ice,
        w:width*(.33-.14*s),alpha:amount*(1-s)*1.06});
    }
    if(close>0) {
      const edge=(lag:number):V3=>{
        const angle=wing-spinRate*lag;
        const radius=sign*length/16;
        return [radius*Math.cos(angle),length*2/16+islandArrowHeight(sec-lag)-h,-radius*Math.sin(angle)];
      };
      for(let i=0;i<4;i++){
        const lag=i*.002,fade=1-i/4;
        halo.push({a:edge(lag),b:edge(lag+.002),color:sign<0?amber:ice,w:.038+.036*fade,
          alpha:close*hold*(.48+.58*release)*fade,hot:.28});
      }
    }
  }
  const burn=hold*(.61+.39*smoothstep(-3.31,-2.4,sec));
  halo.push({a:[0,0,0],w:width*1.36,color:pearl,alpha:burn*(1.57-.87*focus+.36*release),hot:.3},
    {a:[0,0,0],w:width*4.65,color:sea,alpha:burn*(.36-.17*focus)});
  return <group position={[0,h,0]}>
    {length>0&&<CrownArrow spin={spin} length={length} main sec={sec}/>}
    {hold>0&&<GlowQuads items={halo} nearFade={[.32,1.15]}/>}
  </group>;
}
