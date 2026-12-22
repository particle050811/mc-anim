// 泰坦身上抖下来的碎雪：每拍几块、一拍多就没了（不许一直飘着，用户 12-22），从南瓜底、底座顶两道棱边上甩出去往下掉。小方块，带影子带描边，不是光点。
// 位置只看全片秒：第几拍、第几块定种子，跳着渲、倒着渲都一样。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { clamp01, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatAt, beatSec, beatsAt } from '../手书/节拍.ts';
import { titanSize } from './泰坦形体.ts';

/** 碎雪从哪几道棱上掉：离地高、半边长、占几成 */
const ledges = [
  { z: titanSize.lowerTall + titanSize.upperTall - 0.3, half: titanSize.head / 2 + 0.2, share: 0.55 },
  { z: titanSize.lowerTall + 0.6, half: titanSize.lower / 2 + 0.3, share: 0.45 },
];
const gravity = 26;
const lifeBeats = 2;

export type CrumbProps = {
  film: number;
  /** 每拍掉几块 */
  count?: number;
  /** 风把碎雪往场景 +x、+y 带多快（米每秒平方） */
  wind?: readonly [number, number];
  /** 甩得多猛 */
  kick?: number;
  color?: string;
  /** 身子整个倒了几度（TitanPose.tilt），棱边跟着倒；组件自己传 */
  tilt?: readonly [number, number];
};

/** 放在泰坦自己的坐标里（原点在脚下，正面朝 −y） */
export const SnowCrumbs: React.FC<CrumbProps> = ({ film, count = 7, wind = [0, 0], kick = 1, color = '#f2f8ff', tilt = [0, 0] }) => {
  const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(tilt[0]), rad(tilt[1]), 0));
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color, roughness: 1 }), count * lifeBeats);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  }, [count, color]);
  React.useEffect(() => () => {
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    mesh.dispose();
  }, [mesh]);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const now = Math.floor(beatsAt(film));
  for (let b = 0; b < lifeBeats; b++) {
    const beat = now - b, t = film - beatAt(1, 1 + beat);
    for (let i = 0; i < count; i++) {
      const r = (k: number) => hash2(beat * 31 + 7, i * 17, k);
      const pickShare = r(0);
      const ledge = pickShare < ledges[0]!.share ? ledges[0]! : ledges[1]!;
      // 身子往哪边甩，那边的棱上掉得多
      const to = ((beat % 2) + 2) % 2 === 0 ? 1 : -1;
      const along = (r(1) * 2 - 1) * ledge.half, face = r(2);
      const [x0, y0, nx, ny] = face < 0.4 ? [along, -ledge.half, 0, -1] : face < 0.8 ? [to * ledge.half, along, to, 0] : face < 0.9 ? [-to * ledge.half, along, -to, 0] : [along, ledge.half, 0, 1];
      const wait = r(3) * 0.16, u = Math.max(0, t - wait);
      const out = (1.6 + 4.2 * r(4)) * kick;
      p.set(x0, y0, ledge.z).applyMatrix4(lean);
      p.x += (nx * out + to * 2.4 * kick) * u + wind[0] * u * u;
      p.y += ny * out * u + wind[1] * u * u;
      p.z += (0.8 + 3 * r(5)) * kick * u - 0.5 * gravity * u * u;
      const size = (0.35 + 0.65 * r(6) ** 2) * smoothstep(0, 0.05, u) * (1 - clamp01((t - 0.7 * beatSec) / (0.75 * beatSec))) * smoothstep(-0.4, 0.6, p.z);
      e.set(r(7) * 6 + u * (3 + 5 * r(8)), r(9) * 6 + u * 4 * (r(10) - 0.5), r(11) * 6);
      m4.compose(p, q.setFromEuler(e), s.setScalar(Math.max(size, 1e-4)));
      mesh.setMatrixAt(b * count + i, m4);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};
