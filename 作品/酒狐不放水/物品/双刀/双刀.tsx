// 双刀的组件，which 选哪一把：hundredCurses 泪之华（右手，紫）、vergil 閻魔刀（左手，蓝）。单位 MC 像素，坐标、锚点见 刀位.ts，拿在酒狐手上见 握刀.tsx。
//   <DualBlade which glow charm sway />   出鞘的一把，握点在原点、刀身沿 +Z、刃口朝 −Y
//   <DualSheath which blade … />          鞘，鞘口在原点；blade 给 true 时刀插在里面
// 挂饰（柄头的穗、鞘上的坠子和绳头）自己按重力往下垂，刀怎么摆都不用管；sway 给场景坐标（Z 朝上）里额外的加速度（重力 = 1），挥刀时拿它甩。
import { useFrame } from '@react-three/fiber';
import React, { useContext, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Ghost } from '@engine/model/parts.tsx';
import { KATANA_BLOOM_LAYER, useKatanaBloom } from '@库/物品/拔刀剑泛光.tsx';
import { bladeSpecs, sheathLength, type DualBladeKey } from './刀位.ts';
import { buildCloth, syncStudio, type BladeUniforms, type Cloth, type ClothOptions } from './刀材质.ts';
import { bladeFrame, buildBlade, inlaySpan } from './刀身造型.ts';
import { buildHiltCharm, buildSheathCharm, buildSheathTail, hangDown } from './挂饰.ts';
import { buildHilt, charmAt, type Parts } from './柄造型.ts';
import { buildSheath, sheathHangPoints } from './鞘造型.ts';
import { buildTsuba } from './镡造型.ts';
import { Bins, type V3 } from './造型.ts';

type Piece = { cloth: Cloth; geometry: THREE.BufferGeometry };
type Part = 'blade' | 'hiltCharm' | 'sheath' | 'sheathCharm' | 'sheathTail';

const builders: Record<Part, (parts: Parts, key: DualBladeKey) => void> = {
  blade: (parts, key) => {
    parts.within(bladeFrame(key), () => buildBlade(parts.of('steel'), key));
    buildHilt(parts, key);
    buildTsuba(parts, key);
  },
  hiltCharm: buildHiltCharm,
  sheath: buildSheath,
  sheathCharm: buildSheathCharm,
  sheathTail: buildSheathTail,
};
// 几何头一回用到才建，建好全片共用
const built = new Map<string, Piece[]>();
const piecesOf = (part: Part, key: DualBladeKey): Piece[] => {
  const id = `${part}/${key}`;
  let p = built.get(id);
  if (!p) {
    const parts: Parts = new Bins<Cloth>();
    builders[part](parts, key);
    p = parts.build();
    built.set(id, p);
  }
  return p;
};

/** 高光会溢出一圈柔光的料（库里拔刀剑那套泛光，只作用在刀上） */
const blooming: ReadonlySet<Cloth> = new Set(['steel', 'gem']);

const clothOptions = (cloth: Cloth, key: DualBladeKey): ClothOptions => {
  const { z, kissaki } = bladeSpecs[key];
  const length = z.tip - z.tsuba;
  if (cloth === 'steel') return { blade: { length, yokote: length - kissaki, inlay: inlaySpan(key), vergil: key === 'vergil' } };
  if (cloth !== 'lacquer') return {};
  // 漆里的金粉：泪之华鞘口那头密、往鞘尾散成稀星；閻魔刀只在鞘尾火舌底下有一片
  const end = sheathLength(key);
  return { dust: key === 'hundredCurses' ? { color: '#f0c878', from: 0.62, to: 0.05, s0: 2.5, s1: end * 0.72 } : { color: '#7fb0ff', from: 0.03, to: 0.34, s0: end * 0.45, s1: end * 0.95 } };
};

/** 一把刀（连鞘、挂饰）共用一份本色和微光，改强度不重编着色器 */
const useShared = (which: DualBladeKey, glow: number) => {
  const shared = useMemo<BladeUniforms>(() => ({ accent: new THREE.Color(bladeSpecs[which].accent), glow: { value: 1 } }), [which]);
  shared.glow.value = glow;
  return shared;
};

const Pieces: React.FC<{ part: Part; which: DualBladeKey; shared: BladeUniforms; clip?: THREE.Plane }> = ({ part, which, shared, clip }) => {
  const ghost = useContext(Ghost);
  useKatanaBloom();
  const pieces = piecesOf(part, which);
  const materials = useMemo(() => new Map(pieces.map(({ cloth }) => [cloth, buildCloth(cloth, shared, clothOptions(cloth, which))])), [pieces, shared, which]);
  for (const m of materials.values()) { m.clippingPlanes = clip ? [clip] : null; m.clipShadows = true; }
  return (
    <>
      {pieces.map(({ cloth, geometry }) =>
        ghost ? (
          <mesh key={cloth} ref={(m: THREE.Mesh | null) => m?.layers.disable(KATANA_BLOOM_LAYER)} geometry={geometry}>
            <meshBasicMaterial color={ghost.color} transparent opacity={ghost.opacity} depthWrite={false} />
          </mesh>
        ) : (
          <mesh
            key={cloth}
            // 泛光那一遍不认裁切，会照着切掉的那截再描一把刀：切着的时候不泛光
            ref={(m: THREE.Mesh | null) => m?.layers[blooming.has(cloth) && !clip ? 'enable' : 'disable'](KATANA_BLOOM_LAYER)}
            geometry={geometry}
            material={materials.get(cloth)}
            onBeforeRender={syncStudio}
            castShadow
            receiveShadow
          />
        ),
      )}
    </>
  );
};

/** 按重力垂着的挂饰：挂在 at，画之前按父级这一刻的朝向转到垂下去的样子（挂饰.ts 的 hangDown） */
const Hang: React.FC<{ at: V3; front: V3; sway: V3; keep: (down: THREE.Vector3) => void; children: React.ReactNode }> = ({ at, front, sway, keep, children }) => {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (group.current) hangDown(group.current, front, sway, keep);
  }, -5);
  return (
    <group ref={group} position={[...at]}>
      {children}
    </group>
  );
};

/** 柄头的穗：刀尖朝下时别贴着柄穿过去，至少张开这么多 */
const hiltClear = (31 * Math.PI) / 180;
const keepOffHilt = (d: THREE.Vector3) => {
  const lateral = Math.hypot(d.x, d.y);
  if (Math.atan2(lateral, d.z) >= hiltClear) return;
  // 往刃口那侧（−Y）让
  const [x, y] = lateral > 0.05 ? [d.x / lateral, d.y / lateral] : [0, -1];
  d.set(x * Math.sin(hiltClear), y * Math.sin(hiltClear), Math.cos(hiltClear));
};
/** 鞘上的坠子挂在 −X 那面：不往鞘里钻 */
const keepOffSheath = (d: THREE.Vector3) => {
  if (d.x <= -0.07) return;
  if (Math.hypot(d.y, d.z) < 0.1) d.y = -1;
  d.x = 0;
  d.normalize();
  d.x = -0.07;
};

const still: V3 = [0, 0, 0];

export type DualBladeProps = {
  which: DualBladeKey;
  /** 刃口、嵌线、宝石的本色微光：0 不亮，1 平常，往上调到 2～4 是蓄力、出招 */
  glow?: number;
  /** 柄头挂不挂穗，默认挂 */
  charm?: boolean;
  /** 挂饰受的额外加速度（场景坐标，重力 = 1） */
  sway?: V3;
  /** 只画这个平面（世界坐标）正面那一侧：从裂缝里往外抽，没出来的那截切掉。画布要开 localClippingEnabled */
  clip?: THREE.Plane;
};

/** 出鞘的一把 */
export const DualBlade: React.FC<DualBladeProps> = ({ which, glow = 1, charm = true, sway = still, clip }) => {
  const shared = useShared(which, glow);
  return (
    <>
      <Pieces part="blade" which={which} shared={shared} clip={clip} />
      {charm && (
        <Hang at={charmAt(which)} front={[-1, 0, 0]} sway={sway} keep={keepOffHilt}>
          <Pieces part="hiltCharm" which={which} shared={shared} clip={clip} />
        </Hang>
      )}
    </>
  );
};

export type DualSheathProps = DualBladeProps & {
  /** 刀插在鞘里；给数字是拔出来多少像素（沿鞘的圆弧滑） */
  blade?: boolean | number;
};

/** 刀拔出 out 像素时，出鞘坐标 → 鞘坐标：沿同一段圆弧往鞘口外滑，刀柄跟着转 */
export const slidMatrix = (which: DualBladeKey, out = 0) => {
  const { arcR, z } = bladeSpecs[which];
  const a = -out / arcR;
  return new THREE.Matrix4()
    .makeTranslation(0, arcR, 0)
    .multiply(new THREE.Matrix4().makeRotationX(-a))
    .multiply(new THREE.Matrix4().makeTranslation(0, -arcR, -z.tsuba));
};

/** 鞘。朝外的一面是 −X，栗形、下绪的结和坠子都在这面。charm 管鞘上的坠子，插着刀时也管柄头的穗 */
export const DualSheath: React.FC<DualSheathProps> = ({ which, blade = false, glow = 1, charm = true, sway = still }) => {
  const shared = useShared(which, glow);
  const hang = useMemo(() => sheathHangPoints(which), [which]);
  const slid = useMemo(() => slidMatrix(which, typeof blade === 'number' ? blade : 0), [which, blade]);
  return (
    <>
      <Pieces part="sheath" which={which} shared={shared} />
      <Hang at={hang.tails} front={hang.out} sway={sway} keep={keepOffSheath}>
        <Pieces part="sheathTail" which={which} shared={shared} />
      </Hang>
      {charm && (
        <Hang at={hang.charm} front={hang.out} sway={sway} keep={keepOffSheath}>
          <Pieces part="sheathCharm" which={which} shared={shared} />
        </Hang>
      )}
      {blade !== false && (
        <group matrix={slid} matrixAutoUpdate={false}>
          <DualBlade which={which} glow={glow} charm={charm} sway={sway} />
        </group>
      )}
    </>
  );
};
