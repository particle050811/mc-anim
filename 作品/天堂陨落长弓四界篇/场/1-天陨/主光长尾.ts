// 近地各界共用末地主箭的速度量级（地形.ts）。余辉保留 0.2 毫秒，和镜头慢放倍数无关。
// 只接既有主光，所有次击、群雨仍用各自的近尾。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep } from '@engine/core/数学.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';

const reach = 120_000_000 * .0002;
const fringe: Rgb = [.065,.63,1.48], thread: Rgb = [.83,1.43,1.82];

// 入射线在距林地或天境地表 51 格内逐渐转直，穿到下界时沿同一竖轴回望。
export function leadAt(y: number, bearing: number, ground = 0): V3 {
  const h = y-ground;
  const r = .22*h*smoothstep(7,51,h);
  return [r*Math.cos(bearing),y,r*Math.sin(bearing)];
}

type Spine = {
  eye: V3; height: number; ground: number; bearing: number;
  start: number; full: number; width: number; fade: number;
};

export function longWake(items: GlowItem[], {eye,height,ground,bearing,start:first,full:last,width,fade}: Spine) {
  if (fade<=0) return;
  // 穿出穹顶时相机会擦过竖直光轴。光片的任一端退到相机后面就会整片消失，
  // 在这段把衔接点挪到眼前，再把擦过镜头的最后一小段细分。
  const skim = 1-smoothstep(1.5,3.5,Math.hypot(eye[0],eye[2]));
  const start = lerp(first,eye[1]-2.7,skim);
  const full = lerp(last,eye[1]-1.6,skim);
  // 对数取点偏重近处，拐弯另按高度细分，防止粗弦切过坑缘。
  const curve = (y: number) => leadAt(y,bearing,ground);
  const range = (p: V3) => Math.hypot(p[0]-eye[0],p[1]-eye[1],p[2]-eye[2]);
  let a = curve(start);
  const scale = Math.max(1,range(a)*.11);
  const log = Math.log1p((height+reach-start)/scale);
  const segment = (y: number) => {
    const b = curve(y);
    const middle = (a[1]+y)*.5;
    const lag = (middle-height)/reach;
    const strength = fade*smoothstep(start,full,middle)*(1-smoothstep(.48,1,lag));
    // 俯冲时尾迹经过镜头侧面，限制它的张角，防止近端撑成白幕。
    const size = Math.min(width,.0046*Math.min(range(a),range(b)))*(1-.63*lag);
    items.push({a,b,color:fringe,w:1.34*size,alpha:.33*strength},
      {a,b,color:thread,w:.44*size,alpha:1.07*strength,hot:.24});
    a=b;
  };
  let knot=ground+7, near=eye[1]-1.2;
  for(let i=1;i<=40;i++){
    const y=start+scale*Math.expm1(log*i/40);
    for(;knot<y&&knot<=ground+51;knot+=4) if(knot>a[1]) segment(knot);
    if(skim>0) for(;near<y&&near<eye[1];near+=.1) if(near>a[1]) segment(near);
    segment(y);
  }
}
