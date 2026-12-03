// 地上的擦痕 `ScrapeMarks`：人被打飞贴地滑过去，地上留一道发黑的印子（受击位移.ts 的 scrapeMarksAt 给从哪到哪、多淡）。
// 画法：贴地一条宽 width 的长方形，黑色半透明盖在地上（不写深度、往镜头拉一点防闪），头尾各收窄一点。放在场景坐标的组里。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '../../engine/core/坐标.ts';

const shape = (() => {
  // 单位长条：x 0～1 沿擦痕、y −0.5～0.5 横过去，两头收成尖
  const g = new THREE.BufferGeometry();
  const pts = [
    [0, 0], [0.08, -0.5], [0.08, 0.5], [0.85, -0.5], [0.85, 0.5], [1, 0],
  ];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, y]) => [x!, y!, 0]), 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
  return g;
})();

export const ScrapeMarks: React.FC<{ marks: readonly { from: V3; to: V3; alpha: number }[]; width?: number }> = ({ marks, width = 0.55 }) => {
  const mats = useMemo(() => new Map<number, THREE.MeshBasicMaterial>(), []);
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  const matOf = (alpha: number) => {
    const k = Math.round(alpha * 20);
    let m = mats.get(k);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.55 * (k / 20), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
      mats.set(k, m);
    }
    return m;
  };
  return (
    <>
      {marks.map((m, i) => {
        const dx = m.to[0] - m.from[0];
        const dy = m.to[1] - m.from[1];
        const len = Math.hypot(dx, dy);
        if (len < 0.05) return null;
        return <mesh key={i} geometry={shape} material={matOf(m.alpha)} position={[m.from[0], m.from[1], m.from[2] + 0.012]} rotation={[0, 0, Math.atan2(dy, dx)]} scale={[len, width, 1]} renderOrder={4} />;
      })}
    </>
  );
};
