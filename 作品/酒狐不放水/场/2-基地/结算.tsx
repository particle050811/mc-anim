// 8 结算：基地崖顶的庭院。尖啸方尖碑激活，镜头从碑顶顺着四层头骨落到最底下那个头：亚波伦活埋顶替；然后酒狐在碑前跳上一部那支舞，史蒂夫躺在旁边的女仆床上。
// 用户 12-22：「把最底下那一层的某个头换掉就好了」，人埋在地里、头露在原来那个头的位置，翅膀都在，头会转，表示还活着；酒狐的舞和上一部最后那支差不多。
// 站位照上一部结算舞用户 11-19 说的来：「镜头离得有点远，跳舞动作看不太清」「正一点」「站中间的 C 位」：碑、酒狐、镜头在一条中轴线上，左边史蒂夫、右边亚波伦。
import React from 'react';
import { fovToLens, rigSpline, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutCubic, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { GirlYaBoLun } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { standPose } from '@库/角色/骨架.tsx';
import { Steve } from '@库/角色/史蒂夫.tsx';
import { MaidBed } from '@库/物品/女仆床.tsx';
import { maidBedSurfaceHeight } from '@库/物品/床尺寸.ts';
import { ShriekRings } from '@库/特效/尖啸声波.tsx';
import { limbBones, limbRest } from '../../角色/亚波伦骨架.ts';
import { faceBones as herFaceBones, herFaceAt } from '../../角色/亚波伦表情.ts';
import { restWing, wingJoints, wingKeysAt, wingShapes, type WingKey, type WingPast, type WingShape } from '../../角色/亚波伦翅膀.ts';
import { faceAttach } from '../../角色/亚波伦贴脸.tsx';
import { DancingFox } from '../../角色/酒狐.tsx';
import { faceTrack } from '../../角色/酒狐表情.ts';
import { level, obelisk } from '../../地点/基地/布局.ts';
import { buriedSkull } from '../../地点/基地/神社.ts';
import { BaseCanvas, page } from './画布.tsx';
import { AutumnAir, slantLight, SlantSky } from './秋光.tsx';
import timeline, { beatAt, buriedWings } from './时间线.ts';

const ground = level.court + 1, cell = (x: number, z: number, y = ground): V3 => [x + 0.5, -(z + 0.5), y];
const top = cell(obelisk.x, obelisk.z, ground + 4), buried = cell(buriedSkull.x, buriedSkull.z);
/** 酒狐站在碑的中轴线上；埋着的那位在她左手边那排头骨里；床在她右手边靠后，床头朝着她 */
const foxSpot: V3 = [top[0], buried[1] - 2.9, ground], bedHead: V3 = [foxSpot[0] - 1.35, buried[1] - 1.55, ground];
const danceAt = timeline.events.dance.sec;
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
  // 她干瞪眼，扑腾两下想把自己拔出来，拔不动
  { from: danceAt + 3.4, cam: (t) => { const k = during(t, 3.4, 1.7); return cam([buried[0] - lerp(0.62, 0.42, k), buried[1] - lerp(2.4, 2.1, k), ground + 0.46], [buried[0] + 0.02, buried[1], ground + 0.54], 42, 3); } },
  // 近景看手和脸
  { from: danceAt + 5.1, cam: (t) => front(2.15, 1.18, 1.12, 38, lerp(-0.42, 0.1, during(t, 5.1, 2.7))) },
  // 从左前方斜着看：左边史蒂夫扭头看她，中间埋着的那位也在看她
  { from: danceAt + 7.8, cam: (t) => { const k = during(t, 7.8, 1.9); return cam([foxSpot[0] - lerp(2.75, 2.45, k), foxSpot[1] - lerp(1.55, 1.75, k), ground + 1.08], [foxSpot[0] - 0.62, foxSpot[1] + 0.72, ground + 0.78], 41); } },
  // 收：正面，慢慢退开一点，碑顶的尖啸也进来；她还是最大的那个
  { from: danceAt + 9.7, cam: (t) => { const k = easeInOutCubic(during(t, 9.7, 4.4)); return cam([foxSpot[0], foxSpot[1] - lerp(2.7, 3.6, k), ground + lerp(1.1, 1.22, k)], [foxSpot[0], foxSpot[1] + 0.4, ground + lerp(0.98, 1.42, k)], lerp(44, 51, k)); } },
];
const camAt = (t: number) => { let i = 0; while (i + 1 < shots.length && shots[i + 1]!.from <= t + 1e-6) i++; return shots[i]!.cam(t); };

// ── 埋着的亚波伦 ──
/** 翅膀从两边的土里伸出来，往上往外张成一把扇子；碰到地面、头骨就穿过去（用户 12-24：是翅膀，不许趴在地上，穿模没关系）。
 * 前缘高高拱着，两根短翅骨垂在下面，和她站着时背后那对一个样；尖始终悬在头骨上头，一搭到地上就又成了蜘蛛腿 */
const wing = (s: Partial<WingShape>): WingShape => ({ ...wingShapes.full, lift: 62, sweep: -6, wrist: 20, fan: 1.6, curl: 1.2, ...s });
const open = wing({}), burst = wing({ lift: 68, wrist: 0, fan: 1.5, curl: 0.1, shiver: 4 });
/** 蔫了：翅骨并成一束，平平地搭在两边的头骨顶上 */
const limp = wing({ lift: 50, sweep: -2, wrist: 45, fan: 0.12, curl: 0.4 });
/** 扑腾：先竖起来，再往两边狠狠一扇；strain 是扇到底还绷着，直发抖 */
const lifted = wing({ lift: 76, sweep: 6, wrist: -2, fan: 0.9, curl: 0.3 }), pressed = wing({ lift: 50, sweep: -12, wrist: 32, fan: 1, curl: 0.9 }), strain: WingShape = { ...pressed, shiver: 3 };
/** 一回扑腾几下，最后一下绷住这么久，拔不动才松 */
const strainSec = 0.3;
const wingKeys: readonly WingKey[] = [
  { t: -9, pose: limp }, { t: buriedWings.startle - 0.07, pose: limp }, { t: buriedWings.startle, pose: burst, ease: 'snap' }, { t: buriedWings.startle + 0.36, pose: burst },
  ...buriedWings.tries.flatMap(({ hits }, i): WingKey[] => {
    const last = hits[hits.length - 1]!, next = buriedWings.tries[i + 1]?.hits[0], give = last + strainSec + 0.28;
    const after: WingKey[] = next === undefined ? [{ t: give, pose: open }] : [{ t: give, pose: limp }, { t: last + 1.5, pose: open }, { t: next - 0.45, pose: open }];
    return [...hits.flatMap((hit) => [{ t: hit - 0.19, pose: lifted }, { t: hit, pose: pressed }]), { t: last + 0.05, pose: strain }, { t: last + strainSec, pose: strain }, ...after];
  }),
  // 认命：一边先倒，另一边还撑了一会儿，也倒了
  { t: buriedWings.giveUp, pose: open }, { t: buriedWings.giveUp + 0.22, pose: { L: open, R: limp } }, { t: buriedWings.giveUp + 0.55, pose: { L: open, R: limp } }, { t: buriedWings.giveUp + 0.77, pose: limp },
];
const wingsAt = wingKeysAt(wingKeys), wingPast: WingPast = (t) => ({ wing: wingsAt(t, restWing), torso: [0, 0, 0] });
/** 翅膀根在背心，照原样大臂整根埋在土里、翅骨贴着地，还被两边的头骨挡住。整扇放大，往外、往前挪几个像素，大臂抻长从土里伸出来（抬得越高伸得越长）：张开时悬在头骨上头，和她站着时背后那对一个样 */
const wingSize = 1.3, risePerDegree = 0.275;
const wingBones = (t: number) => {
  const now = wingsAt(t, restWing), bones = limbBones(wingJoints(wingPast, t).map((v, i) => {
    const right = i >= 21, c = i % 3, from = limbRest(right ? 'R' : 'L').root[c]!, shift = c === 0 ? (right ? 3 : -3) : c === 1 ? risePerDegree * now[right ? 7 : 0]! : -7;
    return from + (v - from) * wingSize + shift;
  }));
  // 抻长的骨头会跟着变粗，压回来
  return Object.fromEntries(Object.entries(bones).map(([name, p]) => [name, Array.isArray(p.scale) ? { ...p, scale: [p.scale[0]!, Math.min(1.15, p.scale[1]!), Math.min(1.15, p.scale[2]!)] } : p]));
};
/** 往上挣几成：翅膀往下一扇，人跟着拱起来一点，绷着抖，又沉回去 */
const heave = (t: number) => {
  const pull = (from: number, hold: number) => smoothstep01((t - from + 0.13) / 0.17) * (1 - smoothstep01((t - from - hold) / 0.24)) * (1 + 0.14 * Math.sin((t - from) * 52));
  return Math.min(1.1, pull(buriedWings.startle + 0.1, 0.12) + buriedWings.tries.reduce((sum, { hits }) => sum + hits.reduce((all, hit, i) => all + pull(hit, i === hits.length - 1 ? strainSec : 0.08), 0), 0));
};
/** 头：先慢慢转过来瞪镜头，然后跟着酒狐左右转，使劲的时候往后仰；最后垂下去 */
const headTurn = (t: number): V3 => {
  const wake = clamp01((t - buriedWings.startle) / 0.3), follow = clamp01((t - danceAt) / 0.6), given = smoothstep01((t - buriedWings.giveUp - 0.2) / 0.5);
  return [lerp(16, -4 + 5 * Math.sin(t * 1.9), wake) - 9 * heave(t) + 9 * given, lerp(-34 * (1 - wake) + 10 * wake, 26 * Math.sin((t - danceAt) * 2.23), follow * (1 - given)), 5 * Math.sin(t * 2.7) * follow * (1 - given)];
};
const herFace = herFaceAt([
  { t: -9, face: 'closed' }, { t: 1.42, face: 'shock', sec: 0.1 }, { t: 1.98, face: 'strain', sec: 0.1 }, { t: 2.42, face: 'glare', sec: 0.16 },
  { t: danceAt + 1.2, face: 'sideR' }, { t: danceAt + 3.2, face: 'glare' }, { t: beatAt(8.5) - 0.2, face: 'strain', sec: 0.1 }, { t: beatAt(10.2), face: 'bored', sec: 0.2 },
  { t: danceAt + 7.8, face: 'sideR' }, { t: beatAt(19) - 0.2, face: 'strain' }, { t: beatAt(20) + 0.45, face: 'bored' }, { t: beatAt(25.5) - 0.2, face: 'strain' }, { t: buriedWings.giveUp + 0.1, face: 'closed', sec: 0.3 },
]);
const Buried: React.FC<{ t: number }> = ({ t }) => {
  const face = herFace(t);
  return <GirlYaBoLun pose={{ loc: [buried[0], buried[1], ground - buriedDepth + 0.065 * heave(t)], yaw: 180 }} sec={t} bonePose={{ ...wingBones(t), ...herFaceBones(face), bone25: { scale: 0 }, Head: { rot: [...headTurn(t)] } }} attach={faceAttach(face)} />;
};

/** 和教堂地上那个姿势一样四仰八叉（用户 12-24），横着瘫在女仆床上：床放不下，两条腿伸出床沿悬着，头抬起来朝着我们，后来扭过去看她跳 */
const steveAt = (t: number) => {
  const look = smoothstep01((t - danceAt - 7) / 0.5) * (1 - smoothstep01((t - danceAt - 10.2) / 0.5));
  return { ...standPose([0, 0, 0]), ground: 0, armR: 0, armRRoll: -80, armL: 0, armLRoll: -80, legR: -14, legRRoll: -28, legL: -14, legLRoll: -28, headPitch: -58, headYaw: lerp(14, 44, look) };
};
const bedMiddle: V3 = [bedHead[0] - 0.62, bedHead[1], ground + maidBedSurfaceHeight + 0.13];

/** 跳舞时的脸，照同一个包里沫沫那款的「狐狐摇」轮着换：睁着眼笑为主，隔一两小节眯一次、挤一次，换到位的那一下踩在拍上。数的是第几拍 */
const danceFace = faceTrack([{ t: -9, face: 'calm' }, ...([
  [0, 'laugh'], [4, 'happy'], [6, 'wink'], [8, 'laugh'], [14, 'wink'], [16, 'laugh'], [18, 'happy'], [20, 'laugh'], [24, 'happy'], [26, 'laugh'], [29, 'wink'],
] as const).map(([n, face]) => ({ t: beatAt(n) - 0.08, face, sec: 0.1 }))]);

export const Settlement: React.FC<{ t: number }> = ({ t }) => {
  const face = danceFace(t), rig = camAt(t);
  return (
    <BaseCanvas rig={rig} mood="day" sec={t} light={slantLight} sky={<SlantSky eye={rig.pos} />}>
      <AutumnAir t={t} rig={rig} fox={foxSpot} buried={buried} danceAt={danceAt} closeAt={danceAt + 9.7} />
      <ShriekRings p={top} sec={t - 0.12} scale={4.2} rise={0.9} glow={1.6} />
      <Buried t={t} />
      <group position={foxSpot} rotation={[0, 0, rad(180)]}>
        <DancingFox sec={t - danceAt} face={face} />
      </group>
      <MaidBed 位={bedHead} facing="east" />
      <group position={bedMiddle} rotation={[0, 0, Math.PI + 0.2]}>
        <group position={[0, 1.1, 0]} rotation={[Math.PI / 2, 0, 0]}><Steve pose={steveAt(t)} /></group>
      </group>
    </BaseCanvas>
  );
};
