// S05～S07 对峙：主角背后那台机位（镜头/对峙机位.ts）前方黑暗里排开的敌人。坐标是舞台坐标：主角在原点背对镜头，+y 往画面里。
// 一只一段戏，写成「第几拍到什么姿势」的表（戏.ts），挨着的两只不做同一件事；摆动退到底下。每镜一只主戏：S05 右边的大牛，S06 正中的大肉块，S07 掉了头的那只。
// 真地形从主角脚下往前一路低下去，敌人只露到主角腰上：所以地面先补平，再在两边垫血肉台子，后排站得高，中间留一条谷。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, deg, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { fbm, hash2, simplex2 } from '@engine/core/噪声.ts';
import { stickTip, strain } from '../../角色/姿势.ts';
import { beatPulse, beatSec } from '../../演出/节拍.ts';
import { Ink } from '../../演出/画布.tsx';
import type { PlacedBlock } from '@engine/model/方块拼搭.tsx';
import { BlockPile, columnBlocks, Splash, Swarm, type Area } from '../方块群.tsx';
import { front, giantAct, giantAt, maw } from '../补光.ts';
import { beatIn, leap, perform, stride, waddle, type Cue, type Leaps, type Steps } from '../戏.ts';
import type { Ground } from '../血肉植被.tsx';
import { beastRest, Livestock, type BeastPose, type LivestockProps } from '../血肉家畜.tsx';
import { blobRest, FleshBlob, GiantFleshBlob, type BlobPose, type BlobSkin } from '../血肉块.tsx';
import { CorruptedGolem, FleshLump, RottenHead, victimRest, type VictimPose } from '../染血雪傀儡.tsx';
import { DarkEyes, scatterEyes } from '../孢子.tsx';

/** start 是这一镜第 1 拍的全片秒 */
export type FaceOffProps = { film: number; start: number; ground?: Ground };
export const flatGround: Ground = () => 0;
/** 站在 (x, y) 朝主角看要转几度，amount 0～1 是身子转过去多少 */
const towardHero = (x: number, y: number, amount = 1) => deg(Math.atan2(-x, y)) * amount;
const hero: V3 = [0, 0, 1.4];

// ---------- 场地 ----------
const edge = simplex2(12), patch = simplex2(33);
const fleshPick = (i: number, j: number, k: number) => {
  const n = fbm(patch, i, j + k * 2, 9, 3);
  return n > 0.24 ? 'biomancy:primal_flesh' : n > -0.18 ? 'biomancy:malignant_flesh' : hash2(i, j, k) > 0.5 ? 'biomancy:fibrous_flesh' : 'biomancy:porous_primal_flesh';
};
const arena: Area = [-12, -2, 14, 26];
/** 台子：左前角、右后角（舞台坐标）、多高 */
type Plateau = readonly [x0: number, y0: number, x1: number, y1: number, height: number];
/** 右后方垫高一堆，挡住后面那棵没被吃掉的带雪矮树 */
const mound: Plateau = [9, 15, 14, 20, 4];
/** 垫平的地面，和垫上去的方块。台子的边啃掉几格，不是正方正方的 */
const useArena = (ground: Ground, plateaus: readonly Plateau[]) =>
  useMemo(() => {
    const raised: Ground = (i, j) => {
      const own = ground(i, j) ?? 0;
      if (i < arena[0] || i >= arena[2] || j < arena[1] || j >= arena[3]) return own;
      let top = j < 14 || Math.abs(i) < 9 ? 0 : own;
      for (const [x0, y0, x1, y1, h] of plateaus) {
        const inset = Math.min(i + 0.5 - x0, x1 - i - 0.5, j + 0.5 - y0, y1 - j - 0.5);
        if (inset > 0.8 + 0.7 * edge(i / 1.7, j / 1.7) || (inset > 0 && inset <= 1 && edge(i / 1.7 + 5, j / 1.7) > -0.2)) top = Math.max(top, h);
      }
      return Math.max(own, top);
    };
    return { raised, blocks: columnBlocks(arena, (i, j) => (raised(i, j)! > (ground(i, j) ?? 0) ? raised(i, j) : null), fleshPick, -3) };
  }, [ground, plateaus]);
const top = (ground: Ground, x: number, y: number) => ground(Math.floor(x), Math.floor(y)) ?? 0;
const chunks = ['#e8384c', '#a81f38', '#ff8a62', '#741528'].map((c) => new THREE.Color(c));

// ---------- S05 肉畜 ----------
type Beast = Pick<LivestockProps, 'kind'> & { x: number; y: number; scale?: number; /** 身子朝主角转过去几成，默认 0.7 */ turn?: number; yaw?: number; seed: number; cues: readonly Cue<BeastPose>[]; steps?: Steps; swing?: number; leaps?: Leaps };
const snap = { lead: 0.45, wind: 0, over: 0.05 }, strike = { lead: 0.45, wind: 0, over: 0.06 }, slow = { lead: 0.77, soft: true };

/** 主戏：右边那头大牛，照原片劫掠兽那段演。前蹄高抬、低头蓄着 → 仰头张嘴吼 → 前蹄砸地 → 压着身子往前逼一步 */
const bull: Beast = {
  kind: 'cow', x: 2.65, y: 4.2, scale: 2, seed: 4,
  cues: [
    [1, { groove: 0.35, stare: 0.55, rear: 26, neck: -50, pawL: 1, pawR: 1, swingL: 76, swingR: 38 }],
    [2, { rear: 38, neck: 42, jaw: 52, swingL: 50, swingR: 92, swell: 0.4, tremble: 2.4 }],
    [2.6, { jaw: 40, neck: 30, tremble: 1.2 }, slow],
    [3, { rear: -5, neck: -34, jaw: 0, pawL: 0, pawR: 0, swingL: 25, swingR: 25, crouch: 3.6, swell: 0, tremble: 0 }, { lead: 0.67, wind: 0.14, over: 0.06 }],
    [3.5, { crouch: 1, rear: 0, neck: -22 }, slow],
    [3.7, { neck: -30, jaw: 0 }, slow],
    [4, { neck: 6, jaw: 46, lunge: 4, crouch: 2 }, { lead: 0.62 }],
    [4.6, { jaw: 26, tilt: 13 }],
  ],
  steps: [[4, 0.75], [4.55, 1.1]],
};
const herd: readonly Beast[] = [
  bull,
  // 左前台子上的牛：低头刨两下蹄子，第 3 拍往前一顶，第 4 拍甩角
  {
    kind: 'cow', x: -2.78, y: 3.3, scale: 1.15, turn: 0.62, seed: 2,
    cues: [
      [1, { groove: 0.4, stare: 0.4, neck: -40, pawL: 1, swingL: 50, crouch: 1 }],
      [1.2, { pawL: 0, slideL: 8 }, strike],
      [1.6, { slideL: -6 }, slow],
      [1.86, { pawL: 1, swingL: 58 }, { lead: 0.53, over: 0 }],
      [2, { pawL: 0, slideL: 8, neck: -48 }, strike],
      [2.4, { slideL: -6 }, slow],
      [2.74, { crouch: 3, lunge: -4, neck: -58, slideL: 0 }, slow],
      [3, { lunge: 6, crouch: 0, neck: 24, jaw: 22, rear: 7 }, { lead: 0.48, wind: 0 }],
      [3.5, { lunge: 1, neck: -16, jaw: 0, rear: 0 }, slow],
      [4, { tilt: 28, neck: -4 }],
      [4.5, { tilt: -28 }],
    ],
    steps: [[3, 0.65]],
  },
  // 往前探着咬的猪：左一口、右一口，被砸地吓得一缩，第 4 拍整个扑出来咬
  {
    kind: 'pig', x: -2.35, y: 1.15, scale: 1.1, turn: 0.95, seed: 7,
    cues: [
      [1, { groove: 0.35, stare: 0.3, jaw: 0, neck: -14, reach: 4, lunge: 3, turn: -26 }],
      [1.66, { jaw: 60, neck: 22, reach: 0, lunge: -2, turn: 28 }],
      [2, { jaw: 0, neck: -16, reach: 4.5, lunge: 4 }, strike],
      [2.6, { jaw: 34, reach: 1, lunge: 0, turn: 0, neck: 6 }],
      [3, { jaw: 0, crouch: 2.4, neck: 12, lunge: -4 }, strike],
      [3.66, { jaw: 66, neck: 32, crouch: 3, lunge: -5, stare: 1 }],
      [4, { jaw: 0, neck: -10, reach: 4, lunge: 4, crouch: 0 }, strike],
      [4.5, { jaw: 30, lunge: 1, reach: 1 }],
    ],
    steps: [[1, 0.12], [2, 0.25], [4, 0.45]],
  },
  // 像狗甩水那样甩头的猪
  {
    kind: 'pig', x: 3.3, y: 1.7, scale: 1.1, seed: 12,
    cues: [
      [1, { groove: 0.4, stare: 0.2, neck: -32, tilt: 16 }],
      [1.5, { tilt: -16, reach: 2 }],
      [2, { neck: 4, tilt: 0, reach: 0, crouch: 1.5, stare: 0, shake: 1 }, strike],
      [2.9, { shake: 0.7 }, slow],
      [3, { shake: 0, neck: 26, crouch: 0 }, snap],
      [3.5, { neck: -10, jaw: 26, stare: 0.9 }],
      [4, { shake: 0.85, jaw: 12, stare: 0 }, strike],
      [4.7, { shake: 0, stare: 1, neck: 12 }, slow],
    ],
  },
  // 后面台子上的羊：缩下去，仰脖嘶叫，叫的时候瘤子鼓起来；叫两回，朝两边
  {
    kind: 'sheep', x: -2.35, y: 7.2, scale: 1.15, seed: 21,
    cues: [
      [1, { groove: 0.4, stare: 0.5, neck: -30, crouch: 2.4 }],
      [2, { neck: 52, jaw: 54, reach: 4, swell: 0.6, crouch: -0.5, stare: 0.1, tremble: 3 }],
      [2.75, { neck: 18, jaw: 8, swell: 0.1, reach: 1, tremble: 0 }, slow],
      [3, { neck: -36, crouch: 3, turn: 24 }],
      [4, { neck: 58, jaw: 58, reach: 5, swell: 0.95, crouch: -0.5, turn: -26, tremble: 3.6 }],
      [4.8, { jaw: 40, swell: 0.6 }, slow],
    ],
  },
  // 扑翅跳的鸡，每次落在拍上，一次比一次高
  { kind: 'chicken', x: -1.15, y: 3.6, scale: 1.15, turn: 0.4, seed: 31, cues: [[1, { groove: 0.3, neck: 12 }], [3, { neck: 26, jaw: 34 }], [4, { neck: -8, jaw: 0 }]], leaps: [[1.25, 2, 0.1, 0.62], [2.3, 3, 0.1, 0.85], [3.2, 4, 0.15, 1.15], [4.35, 5, 0.05, 0.7]] },
  // 站在左边台子沿上东张西望的鸡：头左一下右一下，最后转过来盯住主角
  {
    kind: 'chicken', x: -3.85, y: 3.4, yaw: 40, scale: 1.2, seed: 35,
    cues: [
      [1, { groove: 0.25, stare: 0, turn: -58, neck: 8 }],
      [1.5, { turn: 18, tilt: 24 }, snap],
      [2, { turn: 60, tilt: -8, neck: -22 }, snap],
      [2.5, { turn: -34, neck: 14, tilt: -26 }, snap],
      [3, { turn: 0, tilt: 0, crouch: 2.2, neck: -26, wings: 55 }, snap],
      [3.5, { turn: -64, crouch: 0, neck: 18, wings: 0 }, snap],
      [4, { turn: 0, stare: 1, neck: 8, reach: 2.5, tilt: 20 }, snap],
      [4.5, { tilt: -22, jaw: 40 }, snap],
    ],
  },
  // 后排走近的：牛一步一个反拍，步子大；羊碎步，快半截
  { kind: 'cow', x: 7, y: 11.6, scale: 1.2, seed: 41, cues: [[1.5, { groove: 0.4, stare: 0.8, neck: -24, roll: 3 }], [2.5, { neck: -6, tilt: 12, roll: -3 }], [3.5, { neck: -26, tilt: -10, roll: 3 }], [4.5, { neck: 4, jaw: 28, roll: -3 }]], steps: [[1.5, 0.7], [2.5, 1.4], [3.5, 2.1], [4.5, 2.8]], swing: 0.8 },
  { kind: 'sheep', x: -2.05, y: 12.6, scale: 1.1, seed: 44, cues: [[1, { groove: 0.35, neck: -16 }], [2.5, { neck: 10, tilt: -14 }], [4, { neck: -20, tilt: 14 }]], steps: [[1, 0.35], [1.6, 0.7], [2.2, 1.1], [2.8, 1.5], [3.4, 1.95], [4, 2.4], [4.6, 2.85]], swing: 0.5 },
];
const herdLand: readonly Plateau[] = [[-7, 2, -2, 5, 1], [-6, 6, -1, 16, 1], [3, 8, 11, 14, 1], mound];

/** 照表站位、摆姿势的一只 */
const Actor: React.FC<{ beast: Beast; beat: number; film: number; ground: Ground; eyes: number; ink: number }> = ({ beast: { kind, x, y, scale = 1, turn = 0.7, yaw = towardHero(x, y, turn), seed, cues, steps = [], swing, leaps }, beat, film, ground, eyes, ink }) => {
  const pose = perform(beastRest, cues, beat);
  let gait = stride(steps, beat, swing);
  if (leaps) {
    const jump = leap(leaps, beat);
    Object.assign(pose, { hop: jump.height * scale, squash: jump.squash });
    // 在空中扑翅膀，一秒九下
    if (jump.air > 0) pose.wings += 55 + 60 * Math.sin(film * 57);
    gait = { ahead: jump.ahead, feet: [{ at: jump.ahead, lift: 0 }, { at: jump.ahead, lift: 0 }] };
  }
  return <Livestock kind={kind} at={[x, y, top(ground, x, y)]} yaw={yaw} scale={scale} film={film} seed={seed} eyes={eyes} lookAt={hero} pose={pose} gait={gait} ink={ink} />;
};

/** 地面跳起来的时候，这几处站着东西 */
const joltClear = herd.map(({ x, y }) => [x, y] as const);
const farEyes = scatterEyes([-9, 9.5, 15, 22, 2.6, 6.2], 13, 5);
/** 最远处的红眼：一双双往前挪，各眨各的 */
const creepingEyes = (beat: number) => (i: number) => {
  const pace = 0.35 + 0.5 * hash2(i, 81), blink = 1.4 + 3.4 * hash2(i, 82), b = beat + hash2(i, 83), step = b - (0.75 * Math.sin(2 * Math.PI * b)) / (2 * Math.PI);
  return { move: [(hash2(i, 84) - 0.5) * 0.5 * step, -pace * step, 0.06 * Math.sin(step * Math.PI)] as V3, lid: smoothstep(0.05, 0.16, Math.abs(beat - blink)) };
};
/** 蹄子砸下去，周围一圈圈地面方块跳起来：在原来的地面上叠一层一样的，抬起来才露出来。离得越远起得越晚、跳得越矮 */
const joltRings = 7;
const GroundJolt: React.FC<{ at: V3; sec: number; ground: Ground; /** 这几处站着东西，不动 */ clear: readonly (readonly [number, number])[] }> = ({ at, sec, ground, clear }) => {
  const rings = useMemo(() => {
    const out: PlacedBlock[][] = Array.from({ length: joltRings }, () => []);
    for (let i = Math.floor(at[0] - 4); i <= at[0] + 4; i++) for (let j = Math.max(1, Math.floor(at[1] - 4)); j <= at[1] + 4; j++) {
      const dist = Math.hypot(i + 0.5 - at[0], j + 0.5 - at[1]), h = ground(i, j);
      if (dist < 0.9 || dist > 3.9 || h !== at[2] || clear.some(([x, y]) => Math.hypot(i + 0.5 - x, j + 0.5 - y) < 1)) continue;
      out[clamp(Math.round((dist - 0.9) * 1.8 + hash2(i, j, 5) * 1.6), 0, joltRings - 1)]!.push({ state: fleshPick(i, j, h - 1), 位: [i, j, h - 1] });
    }
    return out;
  }, [at[0], at[1], at[2], ground, clear]);
  return (
    <>
      {rings.map((blocks, k) => {
        const u = (sec - 0.035 * k) / 0.3;
        return u > 0 && u < 1 && blocks.length > 0 ? (
          <group key={k} position={[0, 0, lerp(0.5, 0.16, k / (joltRings - 1)) * 4 * u * (1 - u)]}>
            <BlockPile blocks={blocks} />
          </group>
        ) : null;
      })}
    </>
  );
};
/** 前蹄砸在哪：大牛两只前脚中间 */
const stomp = (ground: Ground): V3 => {
  const a = rad(towardHero(bull.x, bull.y, 0.7)), far = 0.75 * bull.scale!;
  return [bull.x + Math.sin(a) * far, bull.y - Math.cos(a) * far, top(ground, bull.x, bull.y)];
};
export const HerdLine: React.FC<FaceOffProps> = ({ film, start, ground = flatGround }) => {
  const { raised, blocks } = useArena(ground, herdLand), beat = beatIn(film, start);
  const since = (at: number) => (beat - at) * beatSec, slam = stomp(raised);
  const digging = herd[1]!, shaking = herd[3]!;
  const hoof: V3 = [digging.x + 0.55, digging.y - 0.5, top(raised, digging.x, digging.y) + 0.05];
  return (
    <>
      <BlockPile blocks={blocks} />
      {herd.map((beast, i) => (
        <Actor key={i} beast={beast} beat={beat} film={film} ground={raised} eyes={beast === bull ? 2.3 : lerp(1.6, 2.1, clamp01(beast.y / 10))} ink={6 + i} />
      ))}
      <Ink id={19} weight={0.8} reach={2}>
        <GroundJolt at={slam} sec={since(3)} ground={raised} clear={joltClear} />
      </Ink>
      <Ink id={18} weight={0.7} reach={2}>
        <Splash at={slam} sec={since(3)} count={110} dir={[-0.1, -0.35, 1]} wide={1.1} speed={[2.2, 9.5]} size={[0.035, 0.24]} floor={slam[2]} life={1.1} colors={chunks} from={0.5} seed={3} />
        {[1.2, 2].map((at) => (
          <Splash key={at} at={hoof} sec={since(at + 0.06)} count={22} dir={[-0.7, 0.9, 0.8]} wide={0.35} speed={[1.4, 3.6]} size={[0.03, 0.1]} floor={hoof[2]} life={0.55} colors={chunks} seed={at * 10} />
        ))}
        {[2, 2.25, 2.5, 2.75, 4, 4.25, 4.5].map((at, k) => (
          <Splash key={at} at={[shaking.x - 0.25, shaking.y - 0.55, top(raised, shaking.x, shaking.y) + 0.75]} sec={since(at)} count={12} dir={[k % 2 ? 1 : -1, -0.3, 0.55]} wide={0.4} speed={[2, 5.5]} size={[0.035, 0.1]} floor={top(raised, shaking.x, shaking.y)} life={0.5} colors={chunks} seed={50 + k} />
        ))}
      </Ink>
      <DarkEyes pairs={farEyes} film={film} glow={1.25} groove={0.5} act={creepingEyes(beat)} />
    </>
  );
};

// ---------- S06 肉块 ----------
type Blob = { skin: BlobSkin; x: number; y: number; scale: number; seed: number; cues: readonly Cue<BlobPose>[]; leaps?: Leaps; /** 趴在第几只背上 */ on?: number };
const blobs: readonly Blob[] = [
  // 敌对的：像史莱姆那样一蹦一蹦往前，大的两拍一跳，小的一拍一跳
  { skin: 'hostile', x: -3.9, y: 4.6, scale: 1.65, seed: 1, cues: [[1, { groove: 0.3 }], [3, { lean: -0.12 }], [4, { lean: 0.16, flare: 0.8 }]], leaps: [[1.3, 2, 0.85, 0.95], [3.25, 4, 0.85, 0.75]] },
  { skin: 'hostile', x: 1.5, y: 4.4, scale: 0.85, seed: 5, cues: [[1, { groove: 0.3 }]], leaps: [[1.15, 1.6, 0.42, 0.5], [2.1, 2.55, 0.42, 0.6], [3.3, 3.62, 0.25, 0.3], [4.15, 4.6, 0.45, 0.65]] },
  // 长眼的：眼珠各转各的，一只接一只停下来盯住主角
  { skin: 'watcher', x: -1.75, y: 5.4, scale: 1.4, seed: 9, cues: [[1, { groove: 0.3, twist: -30 }], [2, { twist: 26, side: 0.12 }, slow], [3, { twist: 0, side: 0, stare: 1, squash: -0.18 }], [4, { squash: 0.24, lean: 0.14 }]] },
  { skin: 'watcher', x: 3.55, y: 7.6, scale: 1.7, seed: 13, cues: [[1, { groove: 0.3, side: -0.14, squash: 0.1 }], [2, { side: 0.16 }, slow], [2.5, { side: 0 }], [3.5, { stare: 1, squash: 0.22 }], [4, { lean: 0.2, squash: -0.1 }]] },
  // 原始的：憋一口，吐出来；第 2 拍吐一小口，第 4 拍吐一大口
  { skin: 'primordial', x: 3.15, y: 2.9, scale: 1.45, seed: 17, cues: [[1, { groove: 0.3, lean: -0.1 }], [1.7, { squash: -0.28, lean: -0.24 }, slow], [2, { squash: 0.2, lean: 0.34, flare: 1.6 }, strike], [2.6, { squash: 0, lean: 0, flare: 0 }, slow], [3.68, { squash: -0.36, lean: -0.32 }, slow], [4, { squash: 0.3, lean: 0.46, flare: 2.4 }, strike], [4.6, { squash: 0, lean: 0.05, flare: 0.3 }, slow]] },
  // 后排的：一只伸长了往这边瞧，第 3 拍被吼得缩成饼，再探出来；一只被吼得往后仰
  { skin: 'primordial', x: 6, y: 9.4, scale: 1.55, seed: 21, cues: [[1, { groove: 0.3, squash: -0.25 }], [2, { squash: 0.75 }], [2.5, { twist: 50, side: 0.1 }], [3, { squash: -0.5, twist: 0, side: 0 }, strike], [4, { squash: 0.5, lean: 0.1 }]] },
  { skin: 'hostile', x: -5.3, y: 8.6, scale: 1.8, seed: 25, cues: [[1, { groove: 0.35, twist: 24 }], [2, { twist: -18 }], [3, { lean: -0.42, squash: -0.2, twist: 0 }, strike], [4, { lean: 0.2, squash: 0.1, flare: 1 }]] },
  // 小的在大的背上弹
  { skin: 'watcher', x: 0, y: 0, scale: 0.6, seed: 29, cues: [[1, { groove: 0.2 }], [3, { stare: 1 }]], leaps: [[1.1, 1.45, 0, 0.35], [1.6, 2.35, 0, 0.95], [2.5, 2.9, 0, 0.4], [3.05, 3.5, 0, 0.55], [3.6, 4.4, 0, 1]], on: 0 },
  { skin: 'hostile', x: 0, y: 0, scale: 0.55, seed: 33, cues: [[1, { groove: 0.2 }]], leaps: [[1.5, 2, 0, 0.6], [2.2, 2.5, 0, 0.3], [2.65, 3.2, 0, 0.7], [3.4, 4, 0, 0.55], [4.2, 4.6, 0, 0.4]], on: 3 },
];
const blobLand: readonly Plateau[] = [[-6, 1, -2, 6, 1], [-8, 7, -3, 11, 1], [2, 6, 9, 12, 1], mound];
const spit = ['#ff3a2c', '#ff8a4a', '#8c0f22', '#ffe2c0'].map((c) => new THREE.Color(c));
/** 张嘴那一下喷出来的碎肉和牙渣：朝镜头散开，先快后慢，掉下去 */
const MawBurst: React.FC<{ from: V3; sec: number }> = ({ from, sec }) => {
  if (sec < 0 || sec > 1.2) return null;
  const turn = new THREE.Quaternion(), axis = new THREE.Vector3();
  return (
    <Ink id={16} weight={0.6} reach={2}>
      <Swarm
        max={130}
        kind="light"
        write={(put) => {
          for (let i = 0; i < 130; i++) {
            const r = (k: number) => hash2(i, 907, k), life = 0.5 + 0.7 * r(1);
            if (sec > life) continue;
            const a = r(2) * Math.PI * 2, wide = 0.25 + 1.1 * Math.sqrt(r(3)), speed = lerp(9, 24, r(4)), gone = (1 - Math.exp(-3.2 * sec)) / 3.2;
            const p = [from[0] + Math.cos(a) * wide * (1.2 + speed * 0.42 * gone), from[1] - speed * gone, from[2] + Math.sin(a) * wide * (1.2 + speed * 0.42 * gone) - 3.4 * sec * sec];
            // 飞到主角前面就别再来了，挡脸
            if (p[1]! < 3) continue;
            const s = lerp(0.07, 0.3, r(5) ** 2) * (1 - (sec / life) ** 3), c = r(6);
            axis.set(r(7) - 0.5, r(8) - 0.5, r(9) - 0.5).normalize();
            put(p, s, spit[c > 0.85 ? 3 : c > 0.5 ? 2 : c > 0.25 ? 1 : 0]!, turn.setFromAxisAngle(axis, 5 * r(10) + 9 * sec));
          }
        }}
      />
    </Ink>
  );
};
/** 吸气：四面八方的碎屑往嘴里钻，越近越快；第 3 拍前收住 */
const Inhale: React.FC<{ to: V3; beat: number }> = ({ to, beat }) => {
  const pull = smoothstep(0.9, 1.3, beat) * (1 - smoothstep(2.8, 2.92, beat));
  if (pull <= 0) return null;
  return (
    <Swarm
      max={110}
      kind="float"
      opacity={0.95}
      write={(put) => {
        for (let i = 0; i < 110; i++) {
          const r = (k: number) => hash2(i, 611, k);
          const u = (beat * lerp(0.7, 1.15, r(1)) + r(2)) % 1, k = 1 - u ** 2.2, a = r(3) * Math.PI * 2 + 1.6 * u;
          const out = lerp(2.6, 6.5, r(4)) * k, s = lerp(0.05, 0.15, r(5) ** 2) * clamp01(u * 6) * clamp01((1 - u) * 5) * pull;
          put([to[0] + Math.cos(a) * out, to[1] - lerp(3, 9, r(6)) * k, to[2] + Math.sin(a) * out * 0.8], [s, s * (1 + 5 * u), s], spit[r(7) > 0.7 ? 1 : r(7) > 0.35 ? 0 : 2]!);
        }
      }}
    />
  );
};
/** 和它嘴里的光一个颜色：绿的太跳，抢了大肉块 */
const phlegm = ['#ff6a34', '#ff3a22', '#ffc98a'].map((c) => new THREE.Color(c));
/** 吐出去的一口：抛物线飞过来，落地摊开溅一下 */
const Gob: React.FC<{ from: V3; to: V3; sec: number; time: number; size: number }> = ({ from, to, sec, time, size }) => {
  if (sec < 0) return null;
  const u = sec / time;
  return (
    <Ink id={17} weight={0.8} reach={2}>
      <Swarm
        max={26}
        kind="light"
        write={(put) => {
          if (u < 1) {
            for (let i = 0; i < 9; i++) {
              // 一大团后面拖着几小滴
              const v = clamp01(u - i * 0.035), s = size * (i ? 0.62 - 0.05 * i : 1);
              if (v > 0) put([lerp(from[0], to[0], v), lerp(from[1], to[1], v), lerp(from[2], to[2], v) + 4 * 0.9 * v * (1 - v)], [s, s * 1.25, s], phlegm[i % 3]!);
            }
            return;
          }
          const flat = Math.min(1, (sec - time) / 0.08), gone = clamp01(1.4 - (sec - time) / 0.5);
          for (let i = 0; i < 26; i++) {
            const a = hash2(i, 71) * Math.PI * 2, d = size * 2.2 * Math.sqrt(hash2(i, 72)) * flat, s = size * lerp(0.3, 0.85, hash2(i, 73)) * gone;
            put([to[0] + Math.cos(a) * d, to[1] + Math.sin(a) * d, to[2] + 0.03], [s, s, 0.06 + 0.05 * hash2(i, 74)], phlegm[i % 3]!);
          }
        }}
      />
      <Splash at={to} sec={sec - time} count={26} dir={[0, 0, 1]} wide={0.9} speed={[1.2, 3.6]} size={[0.03, 0.09]} floor={to[2]} life={0.55} colors={phlegm} kind="light" seed={size * 10} />
    </Ink>
  );
};
/** S06 肉块：openAt 是大肉块张嘴那一拍，这一镜的第 3 拍 */
export const BlobLine: React.FC<FaceOffProps & { openAt: number }> = ({ film, start, ground = flatGround, openAt }) => {
  const { raised, blocks } = useArena(ground, blobLand), beat = beatIn(film, start);
  const { mouth, lean, swell } = giantAct(film, openAt);
  const placed = blobs.map((blob) => {
    const pose = perform(blobRest, blob.cues, beat), jump = leap(blob.leaps ?? [], beat);
    Object.assign(pose, { hop: jump.height, ahead: jump.ahead, squash: pose.squash + jump.squash });
    return { ...blob, pose, at: [blob.x, blob.y, top(raised, blob.x, blob.y)] as V3, yaw: towardHero(blob.x, blob.y, 0.85) };
  });
  for (const rider of placed) {
    if (rider.on === undefined) continue;
    const mount = placed[rider.on]!, a = rad(mount.yaw);
    rider.yaw = mount.yaw;
    rider.at = [mount.at[0] + Math.sin(a) * mount.pose.ahead, mount.at[1] - Math.cos(a) * mount.pose.ahead, mount.at[2] + mount.pose.hop + mount.scale * (1 + mount.pose.squash) * 0.98];
  }
  const lips = placed[4]!, a = rad(lips.yaw), muzzle: V3 = [lips.at[0] + Math.sin(a) * 0.9, lips.at[1] - Math.cos(a) * 0.9, lips.at[2] + 0.95];
  return (
    <>
      <BlockPile blocks={blocks} />
      {placed.map((blob, i) => (
        <FleshBlob key={i} skin={blob.skin} at={blob.at} yaw={blob.yaw} scale={blob.scale} film={film} seed={blob.seed} pose={blob.pose} gazeAt={hero} eyes={blob.skin === 'watcher' ? 2.2 : 1.5} ink={6 + i} />
      ))}
      <Gob from={muzzle} to={[1.25, 0.9, 0]} sec={(beat - 2) * beatSec} time={0.4} size={0.16} />
      <Gob from={muzzle} to={[0.95, -0.7, 0.02]} sec={(beat - 4) * beatSec} time={0.38} size={0.27} />
      <GiantFleshBlob at={giantAt} film={film} mouth={clamp01(mouth)} throat={0.35 + 2.6 * Math.max(0, mouth) ** 2} groove={0.45} lean={lean} swell={swell} ink={15} />
      <Inhale to={[giantAt[0], giantAt[1] + front + 0.4, giantAt[2] + maw.z]} beat={beat} />
      <MawBurst from={[giantAt[0], giantAt[1] + front + 1.5, giantAt[2] + maw.z]} sec={film - openAt} />
    </>
  );
};

// ---------- S07 同类 ----------
type Victim = { x: number; y: number; seed: number; scale?: number; turn?: number; cues: readonly Cue<VictimPose>[] };
/** 开头歪着头打量它：先往一边、再往另一边。late 晚几拍，lean 先往哪边、歪多少；每只都不一样，一起歪像在做操 */
const peer = (late: number, lean: number): readonly Cue<VictimPose>[] => [[1 + late, { groove: 0.35, headRoll: 26 * lean, headPitch: 4 }], [2 + late, { headRoll: -30 * lean }]];
const both = { left: false, right: false };
const victims = {
  // 甩出一颗血肉球：和主角后来甩雪球同一个动作
  thrower: { x: -2.95, y: 3.1, seed: 12, scale: 1.15, cues: [...peer(0, 1), [3, { headRoll: 0, twist: -26, pitch: -8, raiseR: 66, swingR: -34, raiseL: -18, swingL: 40 }], [3.7, { twist: -36, pitch: -13, raiseR: 74, swingR: -48 }, slow], [4, { twist: 34, pitch: 18, raiseR: 26, swingR: 70, raiseL: -46, swingL: -20, headPitch: -4 }, strike], [4.6, { twist: 12, pitch: 8, raiseR: -40 }, slow]] },
  // 主戏：第 3 拍南瓜掉下来滚到主角脚边，身子还伸手去摸脖子上面
  headless: { x: 2.35, y: 2.2, seed: 5, scale: 1.15, cues: [...peer(0.3, -0.9), [2.8, { headRoll: -44, roll: -8 }, slow], [3, { roll: 7, pitch: 8 }], [3.6, { raiseL: 30, raiseR: 24, swingL: 40, swingR: 40, roll: 0 }], [4, { raiseL: 72, raiseR: 66, swingL: 20, swingR: 24, pitch: -6 }], [4.5, { raiseL: 58, raiseR: 78, twist: 12 }]] },
  // 趴在地上，一条胳膊够一把、拖一截
  crawler: { x: -1.68, y: 4.4, seed: 3, turn: 0.35, cues: [[1, { groove: 0.15, fall: 84, headPitch: -72, headRoll: 22, raiseL: 78, swingL: 10, raiseR: 20, swingR: 30 }], [2, { headRoll: -26, raiseL: 14, raiseR: 80, swingR: 10 }], [3, { headRoll: 8, headPitch: -80, raiseL: 82, raiseR: 12 }], [4, { headPitch: -66, raiseL: 10, raiseR: 86, headRoll: -10 }]] },
  // 头慢慢地拧，连着转一整圈
  spinner: { x: -2.35, y: 7, seed: 2, cues: [...peer(0.15, 0.7), [2.9, { headRoll: 0 }], [4.5, { headYaw: 360, headPitch: -8 }, { lead: 1.9, soft: true }], [4.7, { headRoll: 20 }]] },
  // 抽搐：一阵一阵地乱抖
  twitcher: { x: 4.05, y: 4.4, seed: 6, scale: 1.1, cues: [...peer(0.45, -1), [3, { headRoll: 34, raiseL: 40, raiseR: -70, roll: 9, twist: -20 }, snap], [3.5, { headRoll: -8, roll: -9, twist: 24, raiseL: -60, raiseR: 44 }, snap], [4, { headRoll: 30, headPitch: 26, roll: 10, twist: -14, raiseL: 60 }, snap], [4.5, { headRoll: -34, roll: -6, raiseR: -60 }, snap]] },
  // 张开两条枝条手，一步一挪地走过来
  walker: { x: 2.3, y: 8.2, seed: 9, scale: 1.1, turn: 0, cues: [[1, { groove: 0.3, headRoll: 24, raiseL: 14, raiseR: 26, swingL: 46, swingR: 46 }], [2, { headRoll: -28, raiseL: 30, raiseR: 8 }], [3, { headRoll: 18, raiseL: 6, raiseR: 32 }], [4, { headRoll: -18, raiseL: 34, raiseR: 10, headPitch: -6 }]] },
  // 后排两只：一只两手举过头顶喊，一只伸着一条胳膊够过来
  caller: { x: -5.9, y: 9, seed: 8, scale: 1.1, cues: [...peer(0.25, 0.8), [3, { headRoll: 0, headPitch: -24, raiseL: 66, raiseR: 70, pitch: -8 }], [3.5, { raiseL: 44, raiseR: 48 }], [4, { raiseL: 74, raiseR: 78, headPitch: -30 }]] },
  reacher: { x: 5.1, y: 9, seed: 14, scale: 1.1, cues: [...peer(0.5, -0.7), [3, { headRoll: 10, raiseL: 6, swingL: 92, pitch: 14, twist: -12 }], [4, { raiseL: 12, swingL: 96, pitch: 22, headPitch: -14 }]] },
} satisfies Record<string, Victim>;
const victimLand: readonly Plateau[] = [[-7, 2, -2, 5, 1], [-9, 5, -1, 13, 1], [3, 3, 11, 13, 1], mound];
/** 掉下来的那颗头：离开脖子、落地、弹一下、滚到主角脚边，最后一口一口地啃 */
const RollingHead: React.FC<{ from: V3; to: V3; beat: number; seed: number; scale: number }> = ({ from, to, beat, seed, scale }) => {
  const t = beat - 3, turn = new THREE.Quaternion(), way = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const along = t < 0.45 ? 0.3 * (t / 0.45) : t < 0.85 ? lerp(0.3, 0.62, (t - 0.45) / 0.4) : lerp(0.62, 1, 1 - (1 - clamp01((t - 0.85) / 0.45)) ** 2);
  const arc = t < 0.45 ? lerp(from[2], to[2], (t / 0.45) ** 2) : to[2] + (t < 0.85 ? 4 * 0.42 * ((t - 0.45) / 0.4) * (1 - (t - 0.45) / 0.4) : 0);
  // 滚着往前翻一圈半，停下来时脸朝镜头；停住以后每半拍往上一掀，像在张嘴咬
  const roll = -Math.PI * 2 * along, bite = t > 1.3 ? beatPulse(film0(beat), 5, 0.5) : 0;
  turn.setFromAxisAngle(new THREE.Vector3(Math.sin(way), -Math.cos(way), 0), roll).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55 * bite, 0, rad(12))));
  return <RottenHead seed={seed} at={[lerp(from[0], to[0], along), lerp(from[1], to[1], along), arc]} turn={turn} scale={scale} glow={1 + 1.6 * bite} ink={19} />;
};
/** 镜内第几拍 → 够 beatPulse 用的秒（只看小数部分） */
const film0 = (beat: number) => 0.264 + (beat - 1) * beatSec;
/** S07 同类 */
export const VictimLine: React.FC<FaceOffProps> = ({ film, start, ground = flatGround }) => {
  const { raised, blocks } = useArena(ground, victimLand), beat = beatIn(film, start);
  const { thrower, headless, crawler, walker } = victims;
  const step = waddle([1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5], beat, 0.36 * walker.scale, 30);
  const release = (beat - 4) * beatSec, neck: V3 = [headless.x - 0.1, headless.y - 0.1, top(raised, headless.x, headless.y) + 1.28 * headless.scale];
  const splat: V3 = [-0.78, -0.35, 0.02], fly = 0.3;
  /** 甩球那只右手的尖：第 3 拍前血肉球从手里长出来，脱手以前一直攥着 */
  const handAt = (b: number): V3 => {
    const p = perform(victimRest(thrower.seed), thrower.cues, b);
    return stickTip({ at: [thrower.x, thrower.y, top(raised, thrower.x, thrower.y)], yaw: towardHero(thrower.x, thrower.y, 0.75) }, { twist: p.twist, right: { raise: p.raiseR, swing: p.swingR } }, 'right', thrower.scale);
  };
  const hand = handAt(Math.min(beat, 4)), flown = clamp01(release / fly);
  const ball: V3 = [lerp(hand[0], splat[0], flown), lerp(hand[1], splat[1], flown), lerp(hand[2], splat[2], flown) + 1.1 * flown * (1 - flown)];
  return (
    <>
      <BlockPile blocks={blocks} />
      {Object.values(victims).map((victim: Victim, i) => {
        const { x, y, seed, scale = 1.05, turn = 0.75, cues } = victim;
        const pose = perform(victimRest(seed), cues, beat);
        let at: V3 = [x, y, top(raised, x, y)], yaw = towardHero(x, y, turn);
        if (victim === walker) {
          [at, yaw] = [[x + step.x, y + step.y, at[2]], step.yaw];
          pose.topple += 5 * step.rock;
        }
        // 一路往前拖，手往回扒的时候快一点，中间不停
        if (victim === crawler) at = [x + 0.06 * beat, y - 0.42 * (beat - 1 - (0.6 * Math.sin(2 * Math.PI * beat)) / (2 * Math.PI)), at[2]];
        if (victim === victims.twitcher) {
          // 一阵一阵地抽：几个快慢不一的抖叠着，头、手、身子各抽各的
          const fit = smoothstep(2.8, 3.3, beat) * (0.6 + 0.4 * Math.sin(film * 6.3));
          pose.headRoll += 15 * fit * strain(film, 1);
          pose.headYaw += 13 * fit * strain(film, 2);
          pose.raiseL += 20 * fit * strain(film, 3);
          pose.roll += 4 * fit * strain(film, 4);
        }
        return <CorruptedGolem key={i} at={at} yaw={yaw} film={film} seed={seed} scale={scale} eyes={1.15} pose={pose} missing={both} headless={victim === headless && beat >= 3} ink={6 + i} />;
      })}
      {beat >= 3 && <RollingHead from={neck} to={[0.98, 0.1, 0]} beat={beat} seed={headless.seed} scale={headless.scale} />}
      <Ink id={18} weight={0.8} reach={2}>
        <Splash at={neck} sec={(beat - 3) * beatSec} count={40} dir={[0, -0.3, 1]} wide={0.6} speed={[1.2, 4]} size={[0.035, 0.13]} floor={0} life={0.8} colors={chunks} seed={7} />
        {beat > 2.7 && release < fly && <FleshLump at={ball} turn={new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.6, 0.8, 0), Math.max(0, release) * 14)} scale={1.05 * smoothstep(2.7, 3, beat)} />}
        {release > 0 && release < fly && (
          <Swarm
            max={6}
            write={(put) => {
              for (let i = 1; i < 7; i++) {
                const u = clamp01(release / fly - i * 0.05), s = 0.2 - 0.02 * i;
                put([lerp(hand[0], splat[0], u), lerp(hand[1], splat[1], u), lerp(hand[2], splat[2], u) + 1.1 * u * (1 - u)], s, chunks[i % 3]!, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.6, 0.8, 0), release * 14 + i));
              }
            }}
          />
        )}
        <Splash at={splat} sec={release - fly} count={70} dir={[-0.45, -0.15, 1]} wide={0.75} speed={[1.6, 5.4]} size={[0.04, 0.17]} floor={0} life={0.9} colors={chunks} seed={9} />
      </Ink>
    </>
  );
};
