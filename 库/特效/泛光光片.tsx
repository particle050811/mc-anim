// 泛光光片 `BloomGlowQuads`：光片（光片.tsx 的 GlowQuads）只画进夜幕泛光那一层（夜幕刀光/共用.tsx 的 bloomLayer）：主画面不画，
// 画布上挂着的 NightfallBloom 把它画进离屏图、糊开五级再加回画面，亮核外面一圈柔光（爆炸、音爆的闪光用；刀光本来就走这一层）。
// 泛光那一遍没有场景深度：柔光不被墙挡（真镜头的光晕也会漫过前景）。画布上没挂 NightfallBloom 时这一层什么都看不到。
import React, { useLayoutEffect, useRef } from 'react';
import type * as THREE from 'three';
import { GlowQuads } from './光片.tsx';
import type { GlowItem } from './命中火花状态.ts';
import { bloomLayer } from './夜幕刀光/共用.tsx';

export const BloomGlowQuads: React.FC<{ items: readonly GlowItem[]; nearFade?: readonly [number, number] }> = ({ items, nearFade }) => {
  const ref = useRef<THREE.Group>(null);
  // GlowQuads 的网格是同一个对象（按容量缓存），每次提交后把层设一遍：新挂上来的也在画这一帧之前设好
  useLayoutEffect(() => {
    ref.current?.traverse((o) => o.layers.set(bloomLayer));
  });
  return (
    <group ref={ref}>
      <GlowQuads items={items} nearFade={nearFade} />
    </group>
  );
};
