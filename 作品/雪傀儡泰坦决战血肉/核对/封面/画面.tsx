// 核对-封面：雪球刚脱手，拖着一串雪粒奔山顶那只眼睛去。速度线摆在主角和巨山之间，不盖住它（成片里的速度线是盖在最上面的）。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, mulberry32 } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { mountainOn } from '../../地点/巨山.ts';
import { stickTip, type GolemPose } from '../../角色/姿势.ts';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { Ink } from '../../手书/画布.tsx';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import { BlockCloud, type PutBlock } from '../../血肉/块云.tsx';
import { greyTint } from '../../血肉/料.ts';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { Spores } from '../../生物/孢子.tsx';
import { Hero } from '../../镜头/主角.tsx';
import { farEye, hero, plans, shots, type CoverPlan } from './镜头表.ts';
import seg from './段.ts';

const { seat } = mountainOn('lookup');
const crownYaw = (Math.atan2(seat[0], seat[1]) * -180) / Math.PI;
/** 巨山的样子取雪球在空中那一刻 */
const film = beatAt(11) + 0.35;
/** 刚甩完：身子跟着扑出去，甩出去的那条胳膊还直直指着雪球，另一条往后摆 */
const thrown: GolemPose = { pitch: [9, 11, -16], roll: [-3, -4, -7], twist: -6, headYaw: 14, hop: 0.05, left: { raise: 44, swing: 6 }, right: { raise: 6, swing: -46 } };
/** 雪球拖着几粒雪 */
const tail = 150;
const snow = [greyTint('#ffffff'), greyTint('#e4f1ff'), greyTint('#bcd8fb')] as const;

/** 雪球离手多远：往画面左上偏，侧着看得见它拖的尾巴。照真的弹道摆，尾巴正好挡在它前面 */
const ballAt = (hand: V3): V3 => [hand[0] - 0.92, hand[1] + 0.5, hand[2] + 0.98];
const drawSnowball = (hand: V3, ball: V3) => (put: PutBlock) => {
  const m = new THREE.Matrix4();
  m.makeRotationFromEuler(new THREE.Euler(0.42, 0.5, -0.5)).setPosition(...ball);
  put(m, [0.4, 0.4, 0.4], { tile: 'plainGrey', tint: snow[0], glow: 0.72 });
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
const rayGeometry = (() => {
  const r = mulberry32(21), at: number[] = [], count = 96;
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.8 * (r() - 0.5)) / count) * Math.PI * 2, tip = 0.5 + 0.5 * r(), half = (0.0025 + 0.016 * r() ** 2.4) * 2.6;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    if (r() < 0.3 || s < -0.42) continue;
    at.push(c * tip, s * tip, 0, c * 2.6 - s * half, s * 2.6 + c * half, 0, c * 2.6 + s * half, s * 2.6 - c * half, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
})();
const Rays: React.FC<{ eye: V3; aim: V3; away: number; lens: number }> = ({ eye, aim, away, lens }) => {
  const [from, to] = [new THREE.Vector3(...eye), new THREE.Vector3(...aim)], ahead = to.clone().sub(from).normalize();
  const target = new THREE.Vector3(...farEye).sub(from).normalize(), spot = from.clone().addScaledVector(target, away / target.dot(ahead));
  const face = new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 0, 1)), size = (away * 10.125) / lens;
  return <mesh geometry={rayGeometry} material={rayMaterial} position={spot} quaternion={new THREE.Quaternion().setFromRotationMatrix(face)} scale={size} />;
};

const stand = { at: hero, yaw: 172 }, hand = stickTip(stand, thrown, 'left'), ball = ballAt(hand);
const coverPicture = ({ hearts }: CoverPlan): ShotPicture => ({
  content: ({ frame }) => (
    <>
      <Hero {...stand} pose={thrown} />
      <FleshBody film={film} stage="lookup" watch={[...hero]} />
      <FangCrown film={film} at={seat} yaw={crownYaw} bow={40} gaze={[12, -11]} glow={2} pupil={0.42} open={1.25} flare={20} />
      <Ink id={20} weight={1} reach={3} unit={0.3}>
        <BlockCloud capacity={tail + 1} write={drawSnowball(hand, ball)} />
      </Ink>
      <Ink id={21} weight={0}>
        <Rays eye={[...frame.cam.pos]} aim={[...frame.cam.tgt]} away={14} lens={frame.cam.lens} />
      </Ink>
      <Spores film={film} cam={frame.cam} center={[hero[0] - 0.6, 1.5, 2]} size={[9, 8, 6]} count={130} snow={0.6} seed={4} />
    </>
  ),
  ...(hearts
    ? {
        overlay: ({ frame, page }) => {
          const { at, scale } = heartSpot(frame.cam, [hero[0] + 0.05, 0, 2.2], page);
          return <Hearts film={beatAt(11)} left={4} at={at} pixel={(scale * 0.32) / 9} tilt={-6} />;
        },
      }
    : {}),
});
const pictures = Object.fromEntries(plans.map((plan, i): [string, ShotPicture] => [shots[i]!.key, coverPicture(plan)]));

const picture: React.FC = () => <ShotReel width={seg.width} height={seg.height} film={useCurrentSec()} shots={shots} pictures={pictures} />;
export default picture;
