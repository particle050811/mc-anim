// 贴身副箭从羽根逐束脱离，月内召出的第二批在弧线外侧汇入。所有位置都能按时刻独立求值。
import * as T from 'three';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { across, arcDirection, arcPoint, away, distanceAt } from './天折轨迹.ts';

type Family='escort'|'split'|'moon';
export type Branch={
  family:Family; birth:number; seed:number; phase:number; speed:number; lag:number;
  drift:number; sweep:number; depth:number; width:number; length:number; light:number; tail:number; tone:number;
};

function assemble(){
  const r=mulberry32(12121717);
  const result:Branch[]=[];
  // 羽根先分离，过肩时仍能识别三到五支副箭。远处的束按不同延迟先后切入视锥。
  for(let i=0;i<18;i++)result.push({
    family:'escort',birth:.024+.029*i,seed:r(),phase:i*2.39996+.53,speed:.971+.05*r(),lag:3.2+4.9*r(),
    drift:.023+.057*r(),sweep:.09+.27*r(),depth:1.25+2.7*r(),width:.062+.043*r(),
    length:1.05+.67*r(),light:.75+.55*r(),tail:.054+.078*r(),tone:(i+3)%8,
  });
  for(const family of ['split','moon'] as const){
    const split=family==='split';
    const streams=split?27:43;
    const count=split?26:36;
    for(let k=0;k<streams;k++){
      const azimuth=(k+.18*r())*2.399963;
      const burst=split?.5+.64*r():.04+.77*r();
      const radius=split?.18+.68*r():.37+1.12*r();
      const span=.055+.21*r();
      const speed=split?.88+.23*r():.8+.69*r();
      const spread=split?.07+.17*r():.08+.34*r();
      const shade=Math.floor(8*r());
      for(let i=0;i<count;i++){
        const bright=r()<.068;
        const angle=azimuth+spread*(r()+r()-1);
        const reach=radius*(.71+.49*r());
        result.push({
          family,birth:burst+span*r(),seed:r(),phase:angle,speed:speed*(.89+.21*r()),
          lag:split?2.9+6*r():32+16*r(),drift:reach,sweep:(.1+.45*r())*(k%2?1:-1),
          depth:split?1+2*r():8+9*r(),width:bright?.095+.075*r():.019+.05*r()**2,
          length:bright?.86+.65*r():.41+.65*r(),light:bright?.72+.61*r():.23+.49*r(),
          tail:bright?.088+.089*r():.027+.07*r(),tone:r()<.64?shade:Math.floor(8*r()),
        });
      }
    }
  }
  return result;
}
export const branches=assemble();

export function branchPoint(q:Branch,t:number) {
  const escort=q.family==='escort', moon=q.family==='moon';
  const age=Math.max(0,t-q.birth);
  const base=distanceAt(q.birth);
  const progress=Math.max(0,distanceAt(t)-base);
  // 分出的第一瞬保持主箭速度。月内前锋由膨胀月壳带出，迟到的支流在俯冲阶段从后方追赶。
  const after=progress*smoothstep(0,escort?.48:moon?.57:.26,age);
  const s=moon?progress*q.speed-q.lag:base+progress+(q.speed-1)*after-q.lag;
  const tip=arcPoint(s);
  const open=smoothstep(0,escort?.19:moon?.41:.17,age);
  const spread=smoothstep(.76,1.37,t);
  const yaw=q.phase+q.sweep*open+.23*spread*(q.seed-.5)+(escort?2.57*age:0);
  const reach=escort?q.depth*open+q.drift*after*smoothstep(.88,1.44,t)
    :moon?q.depth+q.drift*(28*open+.29*after)
    :q.depth*open+q.drift*.57*after;
  const r=reach*(1+spread*(q.seed-.37)*(escort?.17:.34));
  // 拐弯内侧压紧，外侧展开。下落时沿两条水平方向错开，避免同轴同心的伞面。
  const tangent=arcDirection(s);
  const side=new T.Vector3().crossVectors(away,tangent).normalize();
  const vertical=new T.Vector3().crossVectors(tangent,side);
  const lock=smoothstep(150,255,s);
  side.lerp(across.clone().negate(),lock).normalize();
  vertical.lerp(away,lock).normalize();
  const offset=r*Math.cos(yaw);
  const bend=smoothstep(14,68,s)*(1-smoothstep(140,209,s));
  const ripple=.09*Math.sin(age*6.1+q.phase)*open;
  const effective=offset>0?offset*(1-bend)+Math.tanh(offset/32)*32*bend:offset;
  return tip.addScaledVector(side,effective).addScaledVector(vertical,r*(Math.sin(yaw)+ripple)+after*((moon?.115:.055)+spread*(q.seed-.43)*(escort?.024:.117)));
}

// 把前景副箭带进近景时，按它与主箭投影的角距柔化亮度。只保护模型轮廓和羽根，星轨本身不绕镜头。
export function leadClearance(time:number,eye:T.Vector3,look:T.Vector3,length:number){
  const s=distanceAt(time);
  const head=arcPoint(s).sub(eye), tail=head.clone().addScaledVector(arcDirection(s),-length);
  const a=head.dot(look), b=tail.dot(look);
  if(a<2||b<2)return ()=>1;
  head.divideScalar(a);
  const line=tail.divideScalar(b).sub(head);
  const inverse=1/Math.max(.000001,line.lengthSq());
  const radius=.58/Math.min(a,b)+.0029;
  const gap=new T.Vector3();
  return (p:T.Vector3,depth:number)=>{
    if(depth<=0)return 0;
    gap.copy(p).multiplyScalar(1/depth).sub(head);
    const projection=Math.max(0,Math.min(1,gap.dot(line)*inverse));
    const d=gap.addScaledVector(line,-projection).length();
    const front=1-smoothstep(a-1,Math.max(a,b)+1,depth);
    return smoothstep(.67+front*.45,2.55+front*.9,d/radius);
  };
}

// 到弧顶之前保留喷发的整体弧形。俯冲时只给贴身副箭和每股少数前锋长曝光，短迹显出纵深。
export function trailStyle(q:Branch,time:number,dist:number,depth:number){
  const close=q.family==='escort';
  const dive=smoothstep(.75,1.066,time);
  const push=smoothstep(.83,1.4,time);
  const accent=close?1:smoothstep(.688,.905,q.seed*.69+q.light*.31);
  const nearby=1-smoothstep(15,70,depth);
  const far=smoothstep(96,324,depth);
  const grade=(.36+.42*accent)*(.93-.22*nearby-.37*far);
  const weight=1+(grade-1)*dive;
  const streak=.245+.204*q.seed+.286*accent+.066*far;
  const span=q.tail*(.68+.64*push)*(1+(streak-1)*dive);
  const width=Math.hypot(q.width,dist*(close?.00127:.00054))*(1-dive*(.39-.21*accent+.09*nearby));
  const power=q.light*(q.family==='moon'?.19+.94*push:.56+.53*push)*weight;
  const scale=1-dive*(.39-.27*accent);
  return {power,width,span,scale,dive,accent};
}
