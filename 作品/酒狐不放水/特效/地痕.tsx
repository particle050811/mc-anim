// 地上的痕迹 `GroundMarks`：把 地痕项.ts 的每一处交给基岩的着色器去画（地痕画法.ts），砸坑另外崩一圈碎渣。放在场景坐标那层，和战场的地面同时在场才看得见。
// 碎渣的路线只看时间：崩出去、落地、躺住，坑在它们就在。
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { GroundMark } from './地痕项.ts';
import { markLeft, setMarks, markUniforms } from './地痕画法.ts';

const each = 18, most = 40, gravity = 24;
/** 基岩的几档灰，掺几块黑曜石 */
const tones = ['#26232a', '#37333a', '#4b464c', '#1a1424', '#2a1d3d'].map((c) => new THREE.Color(c));
const buildRubble = () => {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0 }), each * most);
  mesh.name = '砸坑碎渣';
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.setColorAt(0, tones[0]!);
  return mesh;
};
/** 地上的痕迹眼下是哪一个 GroundMarks 填的 */
let holder: object | null = null;
/** carry：世界劈成两半以后，碎渣跟着自己那半块地走（那一点该乘的变换，不动就给 null） */
export const GroundMarks: React.FC<{ items: readonly GroundMark[]; sec: number; carry?: (at: V3) => THREE.Matrix4 | null }> = ({ items, sec, carry }) => {
  const mesh = useMemo(buildRubble, []);
  setMarks(items, sec);
  // 换场景时新的先填、旧的后拆：地上那几个数已经归别人了就别清
  const me = useRef({});
  holder = me.current;
  useLayoutEffect(() => { const mine = me.current; return () => { if (holder === mine) markUniforms.markCount.value = 0; }; }, []);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let n = 0;
  for (const c of items.filter((x) => x.kind === 'crater' && markLeft(x, sec) > 0).slice(-most)) {
    const rand = mulberry32((c.seed ?? 1) * 97 + 11), age = sec - c.sec, left = markLeft(c, sec);
    for (let i = 0; i < each; i++) {
      const turn = rand() * Math.PI * 2, size = (0.05 + 0.17 * rand() ** 2) * (0.75 + 0.25 * c.size) * left, up = 2.2 + 4.2 * rand(), far = c.size * (0.75 + 0.95 * rand()), land = (2 * up) / gravity, a = Math.min(age, land), spin = (6 + 9 * rand()) * a, tone = Math.floor(rand() * tones.length);
      const k = a / land, at: V3 = [c.at[0] + Math.cos(turn) * far * k, c.at[1] + Math.sin(turn) * far * k, c.at[2] + up * a - 0.5 * gravity * a * a + size * 0.3], along = carry?.(at);
      m.compose(new THREE.Vector3(...at), q.setFromEuler(e.set(spin + rand(), spin * 0.7, rand() * 6.28)), new THREE.Vector3(size * (0.9 + 0.6 * rand()), size, size * (0.6 + 0.5 * rand())));
      mesh.setMatrixAt(n, along ? m.premultiply(along) : m);
      mesh.setColorAt(n, tones[tone]!);
      n++;
    }
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return <primitive object={mesh} />;
};
