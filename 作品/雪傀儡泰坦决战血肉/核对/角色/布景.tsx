// 核对用的替身布景（舞台坐标）：地形、敌人、特效归别的组，这里只搭够看构图的雪坡、云杉、肉地、肉山和眼睛，不进成片。
import React, { useEffect, useMemo } from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { assemblyMeshes, type PlacedBlock } from '@engine/model/方块拼搭.tsx';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { png } from '@engine/model/贴图.ts';
import { createBlockMaterial, glowSlots, setGlow, tileIndex } from '../../角色/方块材质.ts';
import type { BlockPile } from '../../角色/方块堆.ts';
import { linearHex } from '../../角色/南瓜.ts';
import { cachedPile } from '../../角色/泰坦形体.ts';
import { battleMountain } from '../../地点/舞台表.ts';
import type { SceneProps } from '../../手书/放映.tsx';
import { Ink } from '../../手书/画布.tsx';
import { sway } from '../../手书/摆动.ts';
import { innerGlow } from '../../镜头/S15-吃下/镜头.ts';
import { s23Ball, s25Head } from './演员.tsx';

import malgrum from 'asset:贴图/泰坦/阴郁果';
import malgrumPlant from 'asset:贴图/泰坦/阴郁果植株';
import pleasant from 'asset:贴图/泰坦/怡人花';
import pleasantPlant from 'asset:贴图/泰坦/怡人花植株';

const Blocks: React.FC<{ blocks: () => PlacedBlock[]; at?: V3; scale?: number }> = ({ blocks, at = [0, 0, 0], scale = 1 }) => {
  const meshes = useMemo(() => assemblyMeshes(blocks()), []);
  useEffect(() => () => meshes.forEach((m) => m.geometry.dispose()), [meshes]);
  for (const m of meshes) m.castShadow = m.receiveShadow = true;
  return <group position={at} scale={scale}>{meshes.map((m) => <primitive key={m.name} object={m} />)}</group>;
};

const noise = simplex2(7);
/** 起伏的地面：每列只放露得出来的几格 */
const field = (x0: number, x1: number, y0: number, y1: number, level: (x: number, y: number) => number, block: (x: number, y: number, z: number, top: number) => string): PlacedBlock[] => {
  const out: PlacedBlock[] = [];
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const top = level(x, y);
      const low = Math.min(top - 1, ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => level(x + i!, y + j!)));
      for (let z = Math.max(low, top - 8); z < top; z++) out.push({ state: block(x, y, z, top), 位: [x, y, z] });
    }
  return out;
};
const spruce = (x: number, y: number, z: number, tall: number, seen: Set<string>): PlacedBlock[] => {
  const out: PlacedBlock[] = [];
  const put = (state: string, p: [number, number, number]) => {
    const key = p.join();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ state, 位: p });
  };
  for (let k = 0; k < tall; k++) put('minecraft:spruce_log[axis=y]', [x, y, z + k]);
  let r = 0, max = 1;
  for (let k = tall; k >= Math.max(3, tall - 7); k--) {
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) {
        if (r > 0 && Math.abs(i) === r && Math.abs(j) === r) continue;
        put('minecraft:spruce_leaves', [x + i, y + j, z + k]);
        if (r > 0 && Math.max(Math.abs(i), Math.abs(j)) === r) put('minecraft:snow[layers=1]', [x + i, y + j, z + k + 1]);
      }
    if (r >= max) { r = max === 1 ? 0 : 1; max = Math.min(max + 1, 3); } else r++;
  }
  put('minecraft:snow[layers=1]', [x, y, z + tall + 1]);
  return out;
};

const snowHill = () => {
  const level = (x: number, y: number) => (y < 1 ? 0 : y < 5 ? (x > 1 + Math.floor(noise(y * 0.4, 3) * 1.5) ? 1 : 0) : 1 + Math.floor(Math.max(0, y - 5) * 0.2 + 1.2 * noise(x * 0.07, y * 0.09)));
  const seen = new Set<string>();
  const trees = ([[-9, 13, 8], [-3, 20, 10], [4, 12, 8], [9, 17, 9], [13, 11, 7], [17, 20, 10], [-14, 19, 9], [22, 14, 8], [1, 28, 10], [11, 28, 11], [-8, 31, 10]] as const).flatMap(([x, y, h]) => spruce(x, y, level(x, y), h, seen));
  return [...field(-26, 34, -3, 38, level, (x, y) => (hash2(x >> 1, y, 5) > 0.93 && y > 7 ? 'minecraft:dirt' : 'minecraft:snow_block')), ...trees];
};

const fleshFloor = (x0: number, x1: number, y0: number, y1: number) => () =>
  field(x0, x1, y0, y1, (x, y) => (Math.hypot(x, y) < 5 ? 0 : Math.floor(Math.max(0, noise(x * 0.11, y * 0.11) * 2 + Math.max(0, y - 9) * 0.35))), (x, y) => (hash2(x, y, 31) > 0.8 ? 'biomancy:malignant_flesh' : 'biomancy:primal_flesh'));

/** 黑影牲口：身子、头、一双红眼 */
const Beasts: React.FC<{ film: number }> = ({ film }) => (
  <>
    {([[-5.2, 5.4, 1], [-3.1, 7, 0.8], [3, 6.2, 1], [5.4, 5, 1.15], [0.7, 9, 1.3], [-7.6, 8, 1.2]] as const).map(([x, y, k], i) => {
      const a = sway(film, { flip: true });
      return (
        <Ink key={i} id={12 + i} weight={0.8} reach={2}>
          <group position={[x, y, 0]} scale={k} rotation={[0, 0.07 * a, 0.12 * Math.sin(i * 2)]}>
            <mesh position={[0, 0.5, 0.95]} castShadow receiveShadow><boxGeometry args={[0.75, 1.1, 0.7]} /><meshStandardMaterial color="#6a1420" /></mesh>
            <mesh position={[0, -0.25, 1.25]} rotation={[0, 0.1 * a, 0]} castShadow receiveShadow><boxGeometry args={[0.5, 0.4, 0.5]} /><meshStandardMaterial color="#8a2030" /></mesh>
            {[-1, 1].map((s) => <mesh key={s} position={[s * 0.14, -0.47, 1.32]}><boxGeometry args={[0.1, 0.04, 0.07]} /><meshBasicMaterial color={[4, 0.25, 0.2]} /></mesh>)}
            {[[-0.25, 0], [0.25, 0], [-0.25, 0.9], [0.25, 0.9]].map(([lx, ly], j) => <mesh key={j} position={[lx!, ly!, 0.3]} castShadow><boxGeometry args={[0.2, 0.2, 0.6]} /><meshStandardMaterial color="#5a101a" /></mesh>)}
          </group>
        </Ink>
      );
    })}
  </>
);

const useFlesh = (k = 1) => {
  const material = useMemo(() => createBlockMaterial({ snap: 1, detail: 1, seamColor: '#2a0410', seam: 0.7, lift: 0.03 }), []);
  useEffect(() => () => material.dispose(), [material]);
  setGlow(material, glowSlots.ember, { k, color: '#ff3aa8' });
  return material;
};
const Heap: React.FC<{ name: string; make: () => BlockPile; at: V3; scale?: number; id: number; k?: number; unit?: number }> = ({ name, make, at, scale = 1, id, k = 1, unit = 6 }) => {
  const material = useFlesh(k), g = cachedPile(name, make);
  return (
    <Ink id={id} weight={0.8} reach={8} unit={unit}>
      <group position={at} scale={scale}>
        {[g.rim, g.inner].map((geometry, i) => geometry.index!.count > 0 && <mesh key={i} geometry={geometry} material={material} castShadow receiveShadow />)}
      </group>
    </Ink>
  );
};
const reds = ['#8c1230', '#a01a3a', '#6d0d2a', '#7a1450'].map(linearHex);
/** 肉山：四米一格的高度场，山顶平着接獠牙冠 */
const mountain = (): BlockPile => {
  const n = 52, tall = 40;
  const h = (x: number, y: number) => {
    const r = Math.hypot(x - n / 2, y - n / 2);
    return Math.floor(tall * 0.98 * (1 - smoothstep(2, 26, r)) ** 1.25 + 2.4 * noise(x * 0.17, y * 0.17) - (r > 24 ? 9 : 0));
  };
  return { size: [n, n, tall + 4], origin: [-n / 2, -n / 2, 0], solid: (x, y, z) => x >= 0 && y >= 0 && x < n && y < n && z < h(x, y), look: (x, y, z) => ({ tile: tileIndex.packed, color: reds[Math.floor(hash2(x * 3 + z, y, 4) * reds.length)]! }), rim: () => false };
};
const ball = (r: number) => (): BlockPile => {
  const n = Math.ceil(r) * 2;
  const solid = (x: number, y: number, z: number) => Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2, z + 0.5 - n / 2) <= r + 0.1;
  return {
    size: [n, n, n], origin: [-n / 2, -n / 2, -n / 2], solid, rim: () => true,
    look: (x, y, z) => {
      // 竖瞳朝泰坦那边（−x、−y）
      const [dx, dy, dz] = [x + 0.5 - n / 2, y + 0.5 - n / 2, z + 0.5 - n / 2];
      const side = Math.abs(dx - dy) / 1.4, facing = -(dx + dy) / 1.4;
      const pupil = facing > 0 && side < 1.1 && Math.abs(dz) < r * 0.72;
      return pupil ? { tile: tileIndex.coal, color: linearHex('#16000e') } : { tile: tileIndex.packed, color: linearHex('#d02a90'), glow: [glowSlots.ember, facing > r * 0.5 ? 0.75 : 0.28] };
    },
  };
};
const fang = (): BlockPile => ({
  size: [5, 5, 13], origin: [-2.5, -2.5, 0], rim: () => true,
  solid: (x, y, z) => { const bend = Math.floor((z * z) / 60); return Math.abs(x - 2) <= 2 - z / 5 && Math.abs(y - Math.min(4, 1 + bend)) <= 2 - z / 5; },
  look: () => ({ tile: tileIndex.packed, color: linearHex('#f0ddc8') }),
});

/** 山顶：肉台、一圈獠牙、中间那只眼 */
const Crown: React.FC<{ k?: number }> = ({ k = 1 }) => {
  const [x, y, z] = battleMountain.crown;
  return (
    <>
      <Heap name="替身眼" make={ball(s23Ball.radius)} at={s23Ball.center} id={14} k={k} />
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2 + 0.9;
        const s = Math.cos(a) < -0.55 ? 0.62 : 1;
        return <group key={i} position={[x + 12 * Math.cos(a), y + 12 * Math.sin(a), z - 9]} rotation={[0, 0, a + Math.PI / 2]} scale={s}><Heap name="替身牙" make={fang} at={[0, 0, 0]} id={15} /></group>;
      })}
      <Heap name="替身肉台" make={() => ({ size: [30, 30, 14], origin: [-15, -15, 0], rim: () => false, solid: (i, j, l) => i >= 0 && j >= 0 && l >= 0 && i < 30 && j < 30 && l < 14 && Math.hypot(i - 14.5, j - 14.5) < 15 - l * 0.35 + hash2(i >> 1, (j >> 1) * 7 + l, 9) * 1.6, look: (i, j, l) => ({ tile: tileIndex.packed, color: reds[Math.floor(hash2(i, j * 5 + l, 6) * reds.length)]! }) })} at={[x, y, z - 21]} id={16} />
    </>
  );
};
const Mountain: React.FC = () => <Heap name="替身肉山" make={mountain} at={[battleMountain.base[0], battleMountain.base[1], battleMountain.base[2]]} scale={4} id={13} unit={12} />;
/** 决战地面：雪压着肉，零星的云杉比出大小 */
const battleGround = (cx: number, cy: number, z: number, r: number, trees: number) => () => {
  const level = (x: number, y: number) => z + Math.floor(1.6 * noise(x * 0.05, y * 0.05) + Math.max(0, Math.hypot(x - cx, y - cy) - 24) * 0.03 * noise(x * 0.02 + 9, y * 0.02));
  const seen = new Set<string>(), rnd = mulberry32(5);
  const out: PlacedBlock[] = [];
  for (let i = 0; i < trees; i++) {
    const a = rnd() * 6.28, d = 17 + rnd() * (r - 20);
    if (Math.sin(a) < -0.35 && d > 22) continue;
    const x = Math.round(cx + d * Math.cos(a)), y = Math.round(cy + d * Math.sin(a));
    out.push(...spruce(x, y, level(x, y), 7 + Math.floor(rnd() * 5), seen));
  }
  return [...field(cx - r, cx + r, cy - r, cy + r, level, (x, y) => (noise(x * 0.06 + 40, y * 0.06) > 0.32 ? 'biomancy:malignant_flesh' : 'minecraft:snow_block')), ...out];
};

/** 触手：一节节肉块沿曲线排，末梢往细收；frozen 之后那截已经冻成冰 */
const Tentacle: React.FC<{ points: readonly V3[]; thick: number; frozen: number; id: number }> = ({ points, thick, frozen, id }) => (
  <Ink id={id} weight={1} reach={8} unit={6}>
    {points.map((p, i) => {
      const next = points[Math.min(i + 1, points.length - 1)]!, prev = points[Math.max(i - 1, 0)]!;
      const k = i / (points.length - 1), s = thick * (1 - 0.55 * k);
      const cold = k > frozen;
      return (
        <mesh key={i} position={p} rotation={[Math.atan2(next[2] - prev[2], 6) + i * 0.13, i * 0.21, Math.atan2(next[1] - prev[1], next[0] - prev[0])]} castShadow receiveShadow>
          <boxGeometry args={[s * 1.15, s, s]} />
          <meshStandardMaterial color={cold ? (i % 2 ? '#9fdcff' : '#d5f2ff') : i % 3 ? '#a01a3a' : '#d04a70'} />
        </mesh>
      );
    })}
  </Ink>
);
const coil = (from: V3, center: V3, r: number, turns: number, rise: number, n: number): V3[] =>
  Array.from({ length: n }, (_, i) => {
    const k = i / (n - 1), a = 0.4 + k * turns * 6.28, m = clamp01(k * 3.2);
    const at: V3 = [center[0] + r * Math.cos(a), center[1] + r * Math.sin(a), center[2] + rise * (k - 0.5)];
    return [0, 1, 2].map((j) => from[j]! + (at[j]! - from[j]!) * m) as unknown as V3;
  });

const Fruit: React.FC<{ tex: string; at: V3; size: number; turn: number }> = ({ tex, at, size, turn }) => (
  <group position={at} rotation={[Math.PI / 2, turn, 0]} scale={size}><ItemSprite layers={[{ tex: png(tex) }]} /></group>
);

export const sets: Record<string, React.FC<SceneProps>> = {
  'S01-净雪': () => <Blocks blocks={snowHill} />,
  'S05-肉畜': ({ clock }) => <><Blocks blocks={fleshFloor(-16, 16, -8, 22)} at={[0, 0, 0]} /><Beasts film={clock.film} /></>,
  'S11-一颗雪球': ({ clock }) => {
    const t = Math.max(0, clock.sec - 0.3);
    return <><Blocks blocks={fleshFloor(-24, 16, -6, 26)} /><Heap name="远眼" make={ball(9)} at={[-24, 120, 74]} id={14} scale={1.4} />{t > 0 && <Heap name="雪球" make={() => ({ ...ball(2.6)(), look: () => ({ tile: tileIndex.snow, color: [1, 1, 1] }) })} at={[0.02 - 1.5 * t, 1.15 + 11 * t, 1.75 + 5.5 * t]} scale={0.045} id={20} unit={1} />}</>;
  },
  'S12-血浪': () => (
    <><Blocks blocks={fleshFloor(-22, 22, -10, 16)} />
      <Heap name="替身浪" make={() => ({ size: [52, 26, 26], origin: [-26, 0, 0], rim: () => false, solid: (x, y, z) => { if (x < 0 || y < 0 || z < 0 || x >= 52 || y >= 26 || z >= 26) return false; const face = 14 - 11 * Math.sin(Math.min(1, z / 21) * 2.1) + 2.2 * noise(x * 0.13, z * 0.16); return y > face && z < 21 + 3 * noise(x * 0.1, 4) - Math.max(0, 5 - y) * 0.2; }, look: (x, y, z) => ({ tile: tileIndex.packed, color: hash2(x, y * 3 + z, 8) > 0.95 ? linearHex('#ffe0c8') : reds[Math.floor(hash2(x >> 1, (z >> 1) * 3, 6) * reds.length)]! }) })} at={[0, 1, 0]} id={13} />
    </>
  ),
  'S13-裂缝': () => (
    <Blocks scale={0.5} at={[0, 0, 0]} blocks={() => field(-14, 14, -7, 9, (x, y) => { const wall = Math.max(0, Math.abs(x + 0.5 + 1.5 * noise(y * 0.2, 1)) - 4.5) * 4 + Math.max(0, y - 2) * 3.2; const heap = x > 0 && x < 4 && y > -1 && y < 3 ? (x > 1 ? 2 : 1) : 0; return Math.min(16, Math.floor(wall + 0.9 * noise(x * 0.4, y * 0.4) + heap)); }, (x, y, z) => (z < 2 && Math.hypot(x, y + 1) < 5 && hash2(x, y, 3) > 0.35 ? 'minecraft:snow_block' : hash2(x * 3, y + z * 5, 2) > 0.7 ? 'biomancy:primal_flesh' : 'biomancy:malignant_flesh'))} />
  ),
  'S14-双果': () => (
    <><Blocks scale={1} blocks={() => field(-6, 7, 0, 7, (x, y) => (y < 1 ? 0 : 1 + Math.floor(noise(x * 0.4, y) + y * 0.4)), () => 'biomancy:malignant_flesh')} at={[0, 0.9, 0]} /><Blocks blocks={() => field(-3, 3, -2, 1, () => 0, () => 'minecraft:snow_block')} at={[0, 0.2, -0.02]} />
      <Fruit tex={pleasantPlant} at={[-0.24, 0.05, 0.28]} size={0.56} turn={0.1} /><Fruit tex={malgrumPlant} at={[0.36, 0.08, 0.28]} size={0.56} turn={-0.1} /></>
  ),
  'S15-吃下': ({ clock }) => {
    const g = innerGlow(clock.film);
    return <><Blocks scale={1} blocks={() => field(-6, 8, 3, 9, (x, y) => Math.floor(2 + (y - 3) * 0.8 + noise(x * 0.3, y) * 1.4), () => 'biomancy:malignant_flesh')} />{g < 0.5 && <Fruit tex={pleasant} at={[0.52, -0.42, 1.44]} size={0.26} turn={0.5} />}<Fruit tex={malgrum} at={[0.66, -0.16, 1.36]} size={0.26} turn={0.7} /></>;
  },
  'S16-亮眼': () => null,
  'S17-泰坦': () => <><Blocks blocks={battleGround(4, 0, 0, 62, 44)} /><Mountain /></>,
  'S18a-对峙': () => <><Blocks blocks={battleGround(4, 0, 0, 62, 44)} /><Mountain /><Crown /></>,
  'S18b-环冰': () => <><Blocks blocks={battleGround(4, 0, 0, 50, 24)} /><Mountain /><Crown /></>,
  'S19b-缠臂': ({ clock }) => (
    <><Blocks blocks={battleGround(4, 0, 0, 50, 24)} /><Mountain />
      <Tentacle points={coil([70, -4, 22], [19, -13, 32], 3.4, 2.2, 9, 44)} thick={3.4} frozen={0.95 - 0.5 * clock.k} id={14} />
      <Tentacle points={coil([70, 8, 6], [0, 0, 20], 10.6, 1.1, 5, 50)} thick={3.8} frozen={0.9 - 0.25 * clock.k} id={15} />
    </>
  ),
  'S20b-光束': () => <><Blocks blocks={battleGround(battleMountain.crown[0] - 44, -6, battleMountain.crown[2] - 40, 34, 8)} /><Mountain /><Crown /></>,
  'S22b-炸断': () => <><Blocks blocks={battleGround(battleMountain.crown[0] - 44, -6, battleMountain.crown[2] - 40, 34, 8)} /><Mountain /><Crown k={0.6} /></>,
  'S23a-独臂': () => <><Blocks blocks={battleGround(battleMountain.crown[0] - 44, -6, battleMountain.crown[2] - 40, 34, 8)} /><Mountain /><Crown k={0.6} /></>,
  'S23b-抱住': ({ clock }) => <><Mountain /><Crown k={0.9 - 0.5 * clock.k} /></>,
  'S25-雪山': () => (
    <Heap name="替身雪山" id={13} unit={12} scale={4} at={[s25Head[0], s25Head[1] + 6, s25Head[2] - 113]} make={() => {
      const n = 100, tall = 32;
      const h = (x: number, y: number) => {
        const [dx, dy] = [x - n / 2, y - n / 2], r = Math.hypot(dx, dy * 1.2), ridge = Math.abs(Math.sin(Math.atan2(dy, dx) * 2.5 + 0.6));
        return Math.floor(28 * (1 - smoothstep(4, 46, r * (1 + 0.35 * ridge))) ** 1.5 + (r > 5 ? 1.8 * noise(x * 0.11, y * 0.11) : 0));
      };
      return { size: [n, n, tall], origin: [-n / 2, -n / 2, 0], solid: (x, y, z) => x >= 0 && y >= 0 && x < n && y < n && z < h(x, y), look: () => ({ tile: tileIndex.snow, color: [1, 1, 1] }), rim: () => false };
    }} />
  ),
};
