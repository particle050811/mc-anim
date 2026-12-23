// 核对-封面：雪球刚脱手，拖着一串雪粒奔山顶那只眼睛去。速度线摆在主角和巨山之间，不盖住它（成片里的速度线是盖在最上面的）。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, mulberry32, rad } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { mountainOn } from '../../地点/巨山.ts';
import { stickTip, throwPose, type GolemPose } from '../../角色/姿势.ts';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { beatAt } from '../../演出/节拍.ts';
import { Ink } from '../../演出/画布.tsx';
import { ShotReel, type ShotPicture } from '../../演出/放映.tsx';
import { BlockCloud, type PutBlock } from '../../血肉/块云.tsx';
import { greyTint } from '../../血肉/料.ts';
import { FleshBody } from '../../血肉/肉身.tsx';
import { crownEye, FangCrown } from '../../血肉/獠牙冠.tsx';
import { Spores } from '../../生物/孢子.tsx';
import { Hero } from '../../镜头/主角.tsx';
import { release } from '../../镜头/S11-一颗雪球/镜头.ts';
import { farEye, plans, shots, spot, type CoverPlan } from './镜头表.ts';
import seg from './段.ts';

const { seat } = mountainOn('lookup');
const crownYaw = (Math.atan2(seat[0], seat[1]) * -180) / Math.PI, away = Math.hypot(seat[0], seat[1]);
/** 从山座往主角这边挪 m 米、抬高 up 米 */
const nearer = (m: number, up = 0): V3 => [seat[0] * (1 - m / away), seat[1] * (1 - m / away), seat[2] + up];
/** 头探出去、低下来以后眼睛到了哪；没探的那张速度线朝着山顶正中 */
const eyeOf = ({ reach, bow }: CoverPlan['head']): V3 => {
  const c = Math.cos(rad(bow)), n = Math.sin(rad(bow)), [, front, high] = crownEye;
  return reach ? nearer(reach - front * c + high * n, high * c + front * n) : [...farEye];
};
/** 巨山的样子取雪球在空中那一刻 */
const film = beatAt(11) + 0.35;
/** 和成片 S11 甩雪球同一套姿势（那边 画面.tsx 的 hurl）：用左手甩，身子跟着扭过去，右手甩在身后 */
const hurl = (at: number): GolemPose => {
  const p = throwPose(at, release), twist = -(p.twist ?? 0) * 1.35, [hips, chest, head] = p.pitch!.map((x) => x * 1.7) as [number, number, number];
  return { ...p, pitch: [hips, chest, head - 14], roll: [twist * 0.12, twist * 0.1, 0], twist, headYaw: 14 - twist * 0.6, left: p.right!, right: p.left! };
};
/** 球已经出手：左手顺势甩下去，指着地，被身子挡住 */
const thrown: GolemPose = { ...hurl(release + 0.16), left: { raise: -52, swing: 40 } };
/** 雪球拖着几粒雪 */
const tail = 190;
const snow = [greyTint('#ffffff'), greyTint('#e4f1ff'), greyTint('#bcd8fb')] as const;

const drawSnowball = (hand: V3, ball: V3, size: number) => (put: PutBlock) => {
  const m = new THREE.Matrix4();
  m.makeRotationFromEuler(new THREE.Euler(0.42, 0.5, -0.5)).setPosition(...ball);
  put(m, [size, size, size], { tile: 'plainGrey', tint: snow[0], glow: 0.72 });
  for (let i = 0; i < tail; i++) {
    const [h, g, k, q] = [hash2(i, 1, 230), hash2(i, 2, 230), hash2(i, 3, 230), hash2(i, 4, 230)], u = 0.02 + 0.84 * h, wide = 0.025 + 0.15 * u, s = lerp(0.035, 0.15, u) * (0.4 + 0.8 * k * k);
    // 路往下兜成一道弧，雪粒绕着路散开，越靠近雪球越粗；都垫在雪球后面，不挡它
    const at = [0, 1, 2].map((c) => lerp(hand[c]!, ball[c]!, u)) as [number, number, number], a = 6.28 * g, r = wide * Math.sqrt(q);
    m.makeRotationFromEuler(new THREE.Euler(h * 9, g * 9, k * 9)).setPosition(at[0] + Math.cos(a) * r, at[1] + 0.3 * u, at[2] + Math.sin(a) * r - 0.12 * Math.sin(u * Math.PI));
    put(m, [s, s, s], { tile: 'plainGrey', tint: snow[i % 3]!, glow: 0.5, seed: h });
  }
};

/** 速度线：一圈尖角朝着那只眼睛，摆在主角身后。下面那一片空着，不盖巨山的身子 */
const rayMaterial = new THREE.MeshBasicMaterial({ color: '#fff0f2', side: THREE.DoubleSide, fog: false });
const raysFrom = (start: number) => {
  const r = mulberry32(21), at: number[] = [], count = 96;
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.8 * (r() - 0.5)) / count) * Math.PI * 2, tip = start + 0.5 * r(), half = (0.0025 + 0.016 * r() ** 2.4) * 2.6;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    if (r() < 0.3 || s < -0.42) continue;
    at.push(c * tip, s * tip, 0, c * 2.6 - s * half, s * 2.6 + c * half, 0, c * 2.6 + s * half, s * 2.6 - c * half, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
};
const Rays: React.FC<{ eye: V3; aim: V3; center: V3; start: number; away: number; lens: number }> = ({ eye, aim, center, start, away, lens }) => {
  const geometry = useMemo(() => raysFrom(start), [start]);
  const [from, to] = [new THREE.Vector3(...eye), new THREE.Vector3(...aim)], ahead = to.clone().sub(from).normalize();
  const target = new THREE.Vector3(...center).sub(from).normalize(), spot = from.clone().addScaledVector(target, away / target.dot(ahead));
  const face = new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 0, 1)), size = (away * 10.125) / lens;
  return <mesh geometry={geometry} material={rayMaterial} position={spot} quaternion={new THREE.Quaternion().setFromRotationMatrix(face)} scale={size} />;
};

const coverPicture = ({ lift, yaw, ball: fly, ballSize, heart, head, raysFrom: start }: CoverPlan): ShotPicture => {
  const from = ([x, y, z]: V3): V3 => [spot[0] + x, spot[1] + y, lift + z], stand = { at: from([0, 0, 0]), yaw };
  // 雪球往画面左上偏，侧着看得见它拖的尾巴。照真的弹道摆，尾巴正好挡在它前面
  const hand = stickTip(stand, hurl(release), 'left'), ball = from(fly), { reach, ...eye } = head;
  return {
    content: ({ frame }) => (
      <>
        <Hero {...stand} pose={thrown} />
        <FleshBody film={film} stage="lookup" watch={stand.at} />
        <FangCrown film={film} at={nearer(reach)} yaw={crownYaw} {...eye} glow={2} flare={20} />
        <Ink id={20} weight={1} reach={3} unit={0.3}>
          <BlockCloud capacity={tail + 1} write={drawSnowball(hand, ball, ballSize)} />
        </Ink>
        <Ink id={21} weight={0}>
          <Rays eye={[...frame.cam.pos]} aim={[...frame.cam.tgt]} center={eyeOf(head)} start={start} away={14} lens={frame.cam.lens} />
        </Ink>
        <Spores film={film} cam={frame.cam} center={from([-0.6, 1.5, 2])} size={[9, 8, 6]} count={130} snow={0.6} seed={4} />
      </>
    ),
    overlay: ({ frame, page }) => {
      const { at, scale } = heartSpot(frame.cam, from(heart), page);
      return <Hearts film={beatAt(11)} left={4} at={at} pixel={(scale * 0.32) / 9} tilt={-6} />;
    },
  };
};
const pictures = Object.fromEntries(plans.map((plan, i): [string, ShotPicture] => [shots[i]!.key, coverPicture(plan)]));

const picture: React.FC = () => <ShotReel width={seg.width} height={seg.height} film={useCurrentSec()} shots={shots} pictures={pictures} />;
export default picture;
