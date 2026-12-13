// 无尽贪婪 1.12.2-3.3.0.37，ProxyClient 将主箭和子箭都交给 RenderHeavenArrow。
// 渲染类自己提交六张四边形，贴图行号固定为 0。第 10 行开始的紫色箭未被采样。
import * as T from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import heavenPng from 'asset:贴图/天陨/天堂之箭';

const unit = .05625;
export const ARROW = { scale: unit, tipAhead: 4*unit, tailBehind: 12*unit, shakeTicks: 7, hitBack: .05 } as const;
export const heavenLength = 16*unit;
// 密雨、末地主箭的光迹从旧镜头里的展示长度取起点。只在这一入口做等比放大。
export const crownLength = 4.56;

let body: T.BufferGeometry | undefined;
let cutout: T.MeshBasicMaterial | undefined;
let ordered: T.MeshBasicMaterial | undefined;

/** 共用的自然尺寸几何。局部原点为尖端，+Y 指向尾部，实例化时不再平移。 */
export function heavenArrowGeometry() {
  if (body) return body;
  const xyz: number[] = [], uv: number[] = [], indices: number[] = [];
  const face = (angle: number, v: number, width: number, points: readonly V3[]) => {
    const start = xyz.length/3;
    const c = Math.cos(angle), s = Math.sin(angle);
    // 原模型 Rx(angle) · S(.05625) · Tx(-4)，尖端在实体前 4 单位。
    // 再把尖端移到原点、绕 Z 轴转 -90°，便可直接挂在影片的轨迹上。
    for (const [x,y,z] of points) xyz.push((y*c-z*s)*unit, (8-x)*unit, (y*s+z*c)*unit);
    uv.push(0,v/32, width/32,v/32, width/32,(v+5)/32, 0,(v+5)/32);
    indices.push(start,start+1,start+2, start,start+2,start+3);
  };
  const roll = Math.PI/4;
  face(roll,5,5,[[-7,-2,-2],[-7,-2,2],[-7,2,2],[-7,2,-2]]);
  face(roll,5,5,[[-7,2,-2],[-7,2,2],[-7,-2,2],[-7,-2,-2]]);
  for (let i = 1; i <= 4; i++) {
    face(roll+i*Math.PI/2,0,16,[[-8,-2,0],[8,-2,0],[8,2,0],[-8,2,0]]);
  }
  body = new T.BufferGeometry();
  body.setAttribute('position', new T.Float32BufferAttribute(xyz,3));
  body.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
  body.setIndex(indices);
  body.computeVertexNormals();
  return body;
}

/** 原渲染器关闭亮度图和场景光。正反面分别有 UV，逐面剔除背面。 */
export function heavenArrowMaterial() {
  return cutout ??= new T.MeshBasicMaterial({
    map: entityTexture(png(heavenPng)), alphaTest: .1, toneMapped: false, side: T.FrontSide,
  });
}

function orderedMaterial() {
  if (!ordered) {
    ordered = heavenArrowMaterial().clone();
    ordered.transparent = true;
  }
  return ordered;
}

// 主箭与子箭共享同一帧全亮材质。时间和角色只影响外层轨迹，不切换贴图或添加附魔闪光。
type Display = { main?: boolean; sec?: number; spin?: number };

/** 尖端在原点，箭尾沿 +Y。保留星冠箭的弧度自转约定。 */
export function CrownArrow({spin = 0, length = crownLength}: Display & {length?: number}) {
  return <mesh geometry={heavenArrowGeometry()} material={heavenArrowMaterial()}
    scale={length/heavenLength} rotation={[0,spin,0]} dispose={null}/>;
}

/** 离弦和近景分流沿用场景坐标（Z 朝上），p 为实体原点，spin 为度数。 */
export function Arrow({p,dir,spin = 0,shake = -1,onTopOrder}: Display & {
  p: V3; dir: V3; shake?: number; onTopOrder?: number;
}) {
  const [x,y,z] = dir, flat = Math.hypot(x,y);
  const yaw = flat ? Math.atan2(y,x) : z > 0 ? Math.PI : 0;
  const pitch = Math.atan2(z,flat);
  const ticks = ARROW.shakeTicks-shake*20;
  const wobble = shake >= 0 && ticks > 0 ? rad(-Math.sin(3*ticks)*ticks) : 0;
  return <group position={p} rotation={[Math.PI/2,-pitch,yaw,'ZYX']}>
    <group rotation={[0,0,wobble]}>
      <mesh position={[ARROW.tipAhead,0,0]} rotation={[rad(spin),0,Math.PI/2]}
        geometry={heavenArrowGeometry()} material={onTopOrder === undefined ? heavenArrowMaterial() : orderedMaterial()}
        renderOrder={onTopOrder ?? 0} dispose={null}/>
    </group>
  </group>;
}
