// S11 一颗雪球：它抡圆了胳膊把雪球甩向山顶那只眼睛；切成巨眼特写，雪球在眼边「啪」地溅开一小摊白，挂在眼珠上往下淌；眼珠不痛不痒，转过来盯住镜头。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { stickTip, throwPose } from '../../角色/姿势.ts';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { mountainOn } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { Ink } from '../../手书/画布.tsx';
import { hitPulse } from '../../手书/节拍.ts';
import { BlockCloud, type PutBlock } from '../../血肉/块云.tsx';
import { greyTint } from '../../血肉/料.ts';
import { crownEye, FangCrown } from '../../血肉/獠牙冠.tsx';
import { Spores } from '../../生物/孢子.tsx';
import { Hero } from '../主角.tsx';
import { closeEye, eyeCut, farEye, release, snowballHit, stareBeat } from './镜头.ts';

const { seat } = mountainOn('lookup');
const crownYaw = (Math.atan2(seat[0], seat[1]) * -180) / Math.PI;
const stand = { at: [0.25, 0.1, 0] as V3, yaw: 172 };
const hand = stickTip(stand, throwPose(release, release), 'right');
const snow = [greyTint('#ffffff'), greyTint('#e4f1ff'), greyTint('#bcd8fb')] as const;
/** 出手后 t 秒雪球在哪：脱手最快，越飞越小；切镜时正好快到眼前 */
const flight = (t: number): V3 => {
  const k = clamp01(t / 0.62) ** 1.7;
  return [lerp(hand[0], farEye[0], k), lerp(hand[1], farEye[1] - 14, k), lerp(hand[2], farEye[2], k) + 5 * Math.sin(k * Math.PI)];
};
/** 雪球和一路洒下来的雪粒；远了照距离放大，看得见它往哪飞 */
const throwSnow = (film: number) => (put: PutBlock) => {
  const t = film - release, m = new THREE.Matrix4();
  if (t < 0) return;
  const ball = flight(t), grow = (p: V3) => 0.2 + 0.03 * Math.hypot(p[0], p[1], p[2]), big = grow(ball) * 1.25;
  m.makeRotationFromEuler(new THREE.Euler(t * 22, t * 15, 0.4)).setPosition(...ball);
  put(m, [big, big, big], { tile: 'plainGrey', tint: snow[0], glow: 0.55 });
  for (let i = 0; i < 46; i++) {
    const [h, g, k] = [hash2(i, 1, 230), hash2(i, 2, 230), hash2(i, 3, 230)], born = t - 0.012 - 0.2 * h;
    if (born < 0) continue;
    const p = flight(born), age = t - born, wide = grow(p), s = wide * (0.18 + 0.5 * k * k) * (1 - smoothstep(0.12, 0.3, age));
    if (s < 0.004) continue;
    m.makeRotationFromEuler(new THREE.Euler(h * 9 + age * 8, g * 9, k * 9)).setPosition(p[0] + (g - 0.5) * wide * (0.6 + 5 * age), p[1] + (k - 0.5) * wide, p[2] + (h - 0.5) * wide * (0.6 + 5 * age) - 2.4 * age * age);
    put(m, [s, s, s], { tile: 'plainGrey', tint: snow[i % 3]!, glow: 0.4, seed: h });
  }
};
/** 溅在眼珠上的那摊雪：贴着眼球铺开，几道往下淌 */
const splatAt: readonly [number, number] = [-5.6, 2.6];
const splat = (film: number) => (put: PutBlock) => {
  const t = film - snowballHit, m = new THREE.Matrix4();
  if (t < 0) return;
  const cell = 0.62, out = smoothstep(0, 0.07, t), radius = 11.6;
  for (let i = -6; i <= 6; i++) for (let k = -13; k <= 6; k++) {
    const h = hash2(i, k, 231), a = Math.atan2(k, i), d = Math.hypot(i, k) / (3 + 1.7 * Math.sin(a * 5 + 1) * (0.4 + 0.6 * hash2(Math.round(a * 3), 1, 232)));
    const run = k < 0 && [-3, 0, 2].includes(i) && -k < 3 + smoothstep(0.1, 1.6, t) * (4 + 6 * hash2(i, 5, 233));
    if (d > out * (0.92 + 0.3 * h) && !run) continue;
    const x = splatAt[0] + i * cell, z = splatAt[1] + k * cell, high = (run ? 0.3 : 0.9 - 0.45 * d) * (0.6 + 0.8 * h), depth = -Math.sqrt(Math.max(radius * radius - x * x - z * z, 1)) + 6;
    m.makeTranslation(x, depth - high / 2, z);
    put(m, [cell * 1.02, Math.max(high, 0.2), cell * 1.02], { tile: 'plainGrey', tint: snow[h > 0.7 ? 2 : h > 0.4 ? 1 : 0], glow: 0.3, seed: h });
  }
};

const picture: ShotPicture = {
  content: ({ clock: { film }, frame }) => {
    if (film < eyeCut) {
      return (
        <>
          <Hero {...stand} pose={{ ...throwPose(film, release), hop: 0.12 * hitPulse(film, release, 0.12) }} />
          <FangCrown film={film} at={seat} yaw={crownYaw} bow={26} gaze={[13, -18]} glow={1.5} pupil={0.6} open={1.1} flare={12} />
          <Ink id={20} weight={1} reach={3} unit={0.3}>
            <BlockCloud capacity={47} write={throwSnow(film)} />
          </Ink>
          <Spores film={film} cam={frame.cam} center={[-0.6, 1.5, 2]} size={[9, 8, 6]} count={130} snow={0.45} seed={4} />
        </>
      );
    }
    const turn = smoothstep(stareBeat - 0.09, stareBeat + 0.03, film), wince = hitPulse(film, snowballHit, 0.1), t = film - snowballHit;
    const eyeball: V3 = [closeEye[0], closeEye[1] - 4, closeEye[2]], struck: V3 = [eyeball[0] + splatAt[0], eyeball[1] - 5.5, eyeball[2] + splatAt[1]];
    const early = clamp01(-t / 0.05);
    return (
      <>
        <FangCrown film={film} at={[closeEye[0], closeEye[1] - crownEye[1] - 4, closeEye[2] - crownEye[2]]} gaze={[-36 + 32 * turn, -14 + 4 * turn]} pupil={1.35 - 0.85 * turn} open={0.96 - 0.3 * wince + 0.18 * turn} flare={10 * turn + 14 * hitPulse(film, stareBeat, 0.18)} glow={1 + 0.7 * hitPulse(film, stareBeat, 0.2)} />
        <Ink id={20} weight={1} reach={6} unit={1}>
          <group position={eyeball}>
            <BlockCloud capacity={280} write={splat(film)} />
          </group>
          {t < 0 && <BlockCloud capacity={1} write={(put) => put(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(film * 30, film * 20, 0)).setPosition(struck[0] - 9 * early, struck[1] - 16 * early, struck[2] - 7 * early), [2.2, 2.2, 2.2], { tile: 'plainGrey', tint: snow[0], glow: 0.6 })} />}
        </Ink>
        <IceBurst at={struck} sec={t} dir={[-0.35, -1, 0.35]} spread={0.95} count={110} speed={[8, 46]} size={[0.25, 1.5]} from={0.8} gravity={20} life={1} seed={11} />
      </>
    );
  },
};
export default picture;
