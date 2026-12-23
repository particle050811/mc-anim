// 8 结算：基地崖顶的庭院。尖啸方尖碑激活，镜头从碑顶顺着四层头骨落到最底下那个头：亚波伦活埋顶替；然后酒狐在碑前跳上一部那支舞，史蒂夫躺在旁边的女仆床上。
// 用户 12-22：「把最底下那一层的某个头换掉就好了」，人埋在地里、头露在原来那个头的位置，翅膀都在，头会转，表示还活着；酒狐的舞和上一部最后那支差不多。
// 站位照上一部结算舞用户 11-19 说的来：「镜头离得有点远，跳舞动作看不太清」「正一点」「站中间的 C 位」：碑、酒狐、镜头在一条中轴线上，左边史蒂夫、右边亚波伦。
import React from 'react';
import { fovToLens, rigSpline, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutCubic, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { BedrockModelView } from '@engine/model/基岩模型.tsx';
import { GirlYaBoLun } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { standPose } from '@库/角色/骨架.tsx';
import { Steve } from '@库/角色/史蒂夫.tsx';
import { JIUHU } from '@库/角色/九胡.tsx';
import { MaidBed } from '@库/物品/女仆床.tsx';
import { maidBedSurfaceHeight } from '@库/物品/床尺寸.ts';
import { ShriekRings } from '@库/特效/尖啸声波.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { limbBones, limbPose, torsoOf, type LimbGoal } from '../../角色/亚波伦骨架.ts';
import { faceBones as herFaceBones, herFaceAt } from '../../角色/亚波伦表情.ts';
import { faceAttach } from '../../角色/亚波伦贴脸.tsx';
import { foxModelData } from '../../角色/酒狐.tsx';
import { faceBones, faceTrack, foxFaces, type FoxFace } from '../../角色/酒狐表情.ts';
import { FoxFaceMesh } from '../../角色/酒狐脸.tsx';
import { foxDance } from '../../角色/酒狐舞.ts';
import { level, obelisk } from '../../地点/基地/布局.ts';
import { buriedSkull } from '../../地点/基地/神社.ts';
import { BaseCanvas, page } from './画布.tsx';
import timeline from './时间线.ts';

const ground = level.court + 1, cell = (x: number, z: number, y = ground): V3 => [x + 0.5, -(z + 0.5), y];
const top = cell(obelisk.x, obelisk.z, ground + 4), buried = cell(buriedSkull.x, buriedSkull.z);
/** 酒狐站在碑的中轴线上；埋着的那位在她左手边那排头骨里；床在她右手边靠后，床头朝着她 */
const foxSpot: V3 = [top[0], buried[1] - 2.9, ground], bedHead: V3 = [foxSpot[0] - 1.35, buried[1] - 1.55, ground];
const danceAt = timeline.events.dance.sec, grinAt = timeline.events.grin.sec;
/** 脚离地多深：脖子根和地面齐，只露一个头，和旁边那排头骨一样高 */
const buriedDepth = 1.43;

const cam = (pos: V3, tgt: V3, fov: number, roll = 0): Cam => ({ pos, tgt, lens: fovToLens(fov, page.width / page.height), roll });
/** 正对着跳舞的她：离她多远、多高、看多高、镜头往右偏多少 */
const front = (back: number, up: number, look: number, fov: number, right = 0): Cam => cam([foxSpot[0] + right, foxSpot[1] - back, ground + up], [foxSpot[0], foxSpot[1], ground + look], fov);
const during = (t: number, from: number, sec: number) => clamp01((t - danceAt - from) / sec);
const shots: readonly { from: number; cam: (t: number) => Cam }[] = [
  { from: 0, cam: (t) => rigSpline([
    [0, cam([top[0] + 3.4, top[1] - 5.4, top[2] + 2.4], [top[0], top[1], top[2] + 0.9], 50)],
    [1.05, cam([top[0] + 3.4, buried[1] - 3.7, top[2] - 0.6], [top[0] + 1, buried[1] + 1.6, top[2] - 1.8], 50)],
    [1.9, cam([buried[0] + 0.7, buried[1] - 2.3, ground + 0.66], [buried[0], buried[1], ground + 0.38], 44)],
    [danceAt + 0.05, cam([buried[0] + 0.5, buried[1] - 1.9, ground + 0.5], [buried[0], buried[1], ground + 0.36], 42)],
  ], t, { endMode: '停' }) },
  // 正面全身，她在正中，左边史蒂夫、右边埋着的那位
  { from: danceAt, cam: (t) => front(lerp(3.25, 2.85, during(t, 0, 3.4)), 1.16, 0.96, 46) },
  // 她只能干瞪眼，爪子在地上敲
  { from: danceAt + 3.4, cam: (t) => { const k = during(t, 3.4, 1.7); return cam([buried[0] - lerp(0.62, 0.42, k), buried[1] - lerp(1.95, 1.7, k), ground + 0.42], [buried[0] + 0.02, buried[1], ground + 0.36], 42, 3); } },
  // 近景看手和脸
  { from: danceAt + 5.1, cam: (t) => front(2.15, 1.18, 1.12, 38, lerp(-0.42, 0.1, during(t, 5.1, 2.7))) },
  // 从左前方斜着看：左边史蒂夫扭头看她，中间埋着的那位也在看她
  { from: danceAt + 7.8, cam: (t) => { const k = during(t, 7.8, 1.9); return cam([foxSpot[0] - lerp(2.75, 2.45, k), foxSpot[1] - lerp(1.55, 1.75, k), ground + 1.08], [foxSpot[0] - 0.62, foxSpot[1] + 0.72, ground + 0.78], 41); } },
  // 收：正面，慢慢退开一点，碑顶的尖啸也进来；她还是最大的那个
  { from: danceAt + 9.7, cam: (t) => { const k = easeInOutCubic(during(t, 9.7, 4.4)); return cam([foxSpot[0], foxSpot[1] - lerp(2.7, 3.6, k), ground + lerp(1.1, 1.22, k)], [foxSpot[0], foxSpot[1] + 0.4, ground + lerp(0.98, 1.42, k)], lerp(44, 51, k)); } },
  // 片尾：歌一停，切到埋着的那位，和 19 小节被发现时同一张呲牙、同一个构图（用户 12-23 给的表情包）
  { from: grinAt, cam: () => cam([buried[0] - 0.02, buried[1] - 1.32, ground + 0.18], [buried[0] - 0.02, buried[1] - 0.2, ground + 0.2], 40) },
];
const camAt = (t: number) => { let i = 0; while (i + 1 < shots.length && shots[i + 1]!.from <= t + 1e-6) i++; return shots[i]!.cam(t); };

// ── 埋着的亚波伦 ──
/** 往上挣几成：起舞前醒过来挣一下，跳到一半又挣一下，都没出来 */
const heave = (t: number) => { const pull = (from: number, sec: number) => { const u = (t - from) / sec; return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * Math.min(1, u * 1.35) * 0.5) * (1 - smoothstep01(clamp01((u - 0.74) / 0.26))) * (1 + 0.12 * Math.sin(u * 46)); }; return pull(1.55, 0.95) + pull(danceAt + 8.2, 1.3) + 0.8 * pull(danceAt + 11.6, 1.5); };
/** 蛛腿从土里伸出来扒着地：三根爪挨个敲（她在边上干等着），往上挣的时候膝拱高、爪按死 */
const limbsAt = (t: number) => {
  // 手埋在土里，呲牙时两边各伸一根爪子指着嘴角，另外两根撑着地
  if (t >= grinAt) { const at = buriedDepth, claws: LimbGoal = { knee: [0.72, 0.16, at + 0.34], bulge: [0.2, 0.4, 1], inner: [0.165, 0.24, at + 0.07], middle: [0.72, 0.62, at], outer: [0.98, 0.5, at] }; return limbBones(limbPose({ R: claws, L: claws }, torsoOf({})).limbs!.pos); }
  const up = heave(t), at = buriedDepth, tap = (i: number, side: number) => 0.07 * (1 - up) * Math.max(0, Math.sin(2 * Math.PI * (t * 1.17 - i * 0.13 - side * 0.31))) ** 3;
  const goal = (side: number): LimbGoal => ({ knee: [0.5, 0.12, at + 0.3 + 0.1 * up], bulge: [0.35, 0, 1], outer: [0.96, 0.6, at + tap(0, side)], middle: [0.72, 0.74, at + tap(1, side)], inner: [0.45, 0.72, at + tap(2, side)] });
  return limbBones(limbPose({ R: goal(0), L: goal(1) }, torsoOf({})).limbs!.pos);
};
/** 头：先慢慢转过来瞪镜头，然后跟着酒狐左右转，时不时不服气地抬一下 */
const headTurn = (t: number): V3 => {
  if (t >= grinAt) return [0, 0, -5];
  const wake = clamp01((t - 1.5) / 0.35), follow = clamp01((t - danceAt) / 0.6);
  return [lerp(16, -4 + 5 * Math.sin(t * 1.9), wake) - 9 * heave(t), lerp(-34 * (1 - wake) + 10 * wake, 26 * Math.sin((t - danceAt) * 2.23), follow), 5 * Math.sin(t * 2.7) * follow];
};
const herFace = herFaceAt([
  { t: -9, face: 'closed' }, { t: 1.42, face: 'shock', sec: 0.1 }, { t: 2.05, face: 'glare', sec: 0.16 },
  { t: danceAt + 1.2, face: 'sideR' }, { t: danceAt + 3.4, face: 'bored' }, { t: danceAt + 4.3, face: 'glare' },
  { t: danceAt + 7.8, face: 'sideR' }, { t: danceAt + 8.2, face: 'strain' }, { t: danceAt + 9.5, face: 'bored' }, { t: danceAt + 11.6, face: 'strain' }, { t: danceAt + 13.1, face: 'closed', sec: 0.3 }, { t: grinAt - 0.02, face: 'grin', sec: 0.01 },
]);
/** 牙上那一闪，同 戏/看穿.ts */
const glint = (t: number): GlowItem[] => {
  const u = (t - grinAt - 0.14) / 0.4;
  if (u <= 0 || u >= 1) return [];
  const k = Math.sin(Math.PI * u ** 0.6), at: V3 = [buried[0] + 0.018, buried[1] - 0.24, ground + 0.066];
  const ray = (dx: number, dz: number, w: number): GlowItem => ({ a: [at[0] - dx, at[1], at[2] - dz], b: [at[0] + dx, at[1], at[2] + dz], w, color: [1, 0.96, 0.86], alpha: 0.95 * k, hot: 1 });
  return [ray(0, 0.05 * k, 0.01), ray(0.04 * k, 0, 0.009), { a: at, w: 0.018 * k, color: [1, 0.98, 0.92], alpha: k, hot: 1 }];
};
const Buried: React.FC<{ t: number }> = ({ t }) => {
  const face = herFace(t);
  return <GirlYaBoLun pose={{ loc: [buried[0], buried[1], ground - buriedDepth + 0.05 * heave(t)], yaw: 180 }} sec={t} bonePose={{ ...limbsAt(t), ...herFaceBones(face), bone25: { scale: 0 }, Head: { rot: [...headTurn(t)] } }} attach={faceAttach(face)} />;
};

/** 仰躺：两手摊在身侧，头枕床头；她跳到一半，他扭过头来看 */
const steveAt = (t: number) => {
  const look = clamp01((t - danceAt - 7.2) / 0.5);
  return { ...standPose([0, 0, 0]), ground: 0, armR: 6, armRRoll: -14, armL: 6, armLRoll: -14, legR: 0, legRRoll: -4, legL: 0, legLRoll: -4, headPitch: lerp(-8, -26, look), headYaw: -46 * look };
};

/** 跳舞时的脸：笑、眯眼、冲镜头挤一只眼；t 是舞的第几秒 */
const wink: FoxFace = { ...foxFaces.happy, lidR: 0 };
const danceFace = faceTrack([
  { t: -9, face: 'calm' }, { t: 0.2, face: 'happy' }, { t: 1.7, face: 'calm' }, { t: 2.5, face: wink },
  { t: 5.1, face: 'happy' }, { t: 5.9, face: 'smug', sec: 0.16 }, { t: 6.8, face: wink }, { t: 7.8, face: 'calm' }, { t: 8.7, face: 'happy' },
  { t: 9.7, face: 'calm' }, { t: 10.8, face: 'happy' }, { t: 12.1, face: 'calm' }, { t: 13, face: wink },
]);

export const Settlement: React.FC<{ t: number }> = ({ t }) => {
  const face = danceFace(t - danceAt);
  return (
    <BaseCanvas rig={camAt(t)} mood="day" sec={t}>
      <ShriekRings p={top} sec={t - 0.12} scale={2.4} rise={1.6} glow={1.6} />
      <pointLight position={[top[0], top[1] - 0.8, top[2] + 1.4]} color="#5ff2e4" intensity={26 * Math.exp(-((t - 0.12) % 1) * 1.4) * (t < 4 ? 1 : 0.25)} distance={14} decay={1.6} />
      <pointLight position={[buried[0] - 0.4, buried[1] - 1.6, ground + 1]} color="#ffd9b0" intensity={3.2} distance={4} decay={1.4} />
      <Buried t={t} />
      <GlowQuads items={glint(t)} />
      <group position={foxSpot} rotation={[0, 0, rad(180)]}>
        <BedrockModelView model={foxModelData} scale={JIUHU.scale} pose={{ ...foxDance(t - danceAt), ...faceBones(face) }} attach={{ Head: <FoxFaceMesh face={face} /> }} />
      </group>
      <MaidBed 位={bedHead} facing="east" />
      <group position={[bedHead[0] - 1.36, bedHead[1], ground + maidBedSurfaceHeight + 0.13]} rotation={[0, 0, Math.PI / 2]}>
        <group rotation={[Math.PI / 2, 0, 0]}><Steve pose={steveAt(t)} /></group>
      </group>
    </BaseCanvas>
  );
};
