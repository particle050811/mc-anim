// 核对用的替身肉山：真山（地形包）没好之前，给獠牙冠、触手垫一座差不多高、差不多陡的，好看构图和大小。2 米一格，不进正片。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { BlockCloud, type PutBlock } from '../../血肉/块云.tsx';
import { greyTint } from '../../血肉/料.ts';
import { lump, surfaceCells } from '../../血肉/体块.ts';
import { Ink } from '../../手书/画布.tsx';

const step = 2;
const peaks = [[0, 0, 158, 15, 66], [-42, -10, 92, 7, 44], [38, 6, 74, 6, 40], [10, -34, 58, 5, 34]] as const;
const tones = { deep: greyTint('#3f0d2c'), wine: greyTint('#6a1029'), crimson: greyTint('#8c1c3a'), pink: greyTint('#b8506e'), night: greyTint('#1e0719') };

const cells = () =>
  surfaceCells((i, j, k) => {
    const [x, y, z] = [(i + 0.5) * step, (j + 0.5) * step, (k + 0.5) * step];
    return peaks.some(([px, py, high, top, foot]) => {
      if (z > high) return false;
      const a = Math.atan2(y - py, x - px), u = z / high;
      const r = top + (foot - top) * (1 - u) ** 1.35 + lump(a * 4 + px, z / 26, 3, 5) * 5 * (1 - u * 0.6) + lump(x / 7, y / 7, z / 7, 9) * 2.4;
      return Math.hypot(x - px, y - py) < r;
    });
  }, [-50, -40, 0, 48, 36, 80]).map(({ i, j, k }) => {
    const [x, y, z] = [(i + 0.5) * step, (j + 0.5) * step, (k + 0.5) * step], h = hash2(i * 91 + j, k, 3);
    const vein = lump(Math.atan2(y, x) * 7, z / 34, 1, 31), patch = lump(x / 11, y / 11, z / 11, 33);
    const tint = vein > 0.42 ? (h > 0.5 ? tones.pink : tones.crimson) : patch > 0.3 ? (h > 0.4 ? tones.deep : tones.night) : h > 0.55 ? tones.crimson : tones.wine;
    return { at: new THREE.Vector3(x, y, z), h, tint };
  });
let cached: ReturnType<typeof cells> | null = null;

export const StandInMountain: React.FC<{ at: V3 }> = ({ at }) => {
  const all = useMemo(() => (cached ??= cells()), []);
  const write = (put: PutBlock) => {
    const m = new THREE.Matrix4();
    for (const c of all) put(m.makeTranslation(c.at.x, c.at.y, c.at.z), [step, step, step], { tile: 'grainGrey', tint: c.tint, seed: c.h, tileM: 1 });
  };
  return (
    <group position={at}>
      <Ink id={10} weight={0.85} reach={1} unit={2}>
        <BlockCloud capacity={60000} write={write} still={all} />
      </Ink>
    </group>
  );
};
