// S11 一颗雪球：它抡圆了胳膊把雪球甩向山顶那只眼睛；切成巨眼特写，雪球在眼边「啪」地溅开一小摊白，眼皮一眨，再睁开时雪还挂在眼珠上往下淌；眼珠慢慢瞟了一眼，第 3 拍转过来盯住镜头。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { stickTip, throwPose, type GolemPose } from '../../角色/姿势.ts';
import { tiles } from '../../冰雪/体素.ts';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { mountainOn } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../演出/放映.tsx';
import { Ink } from '../../演出/画布.tsx';
import { hitPulse } from '../../演出/节拍.ts';
import { BlockCloud, type PutBlock } from '../../血肉/块云.tsx';
import { greyTint } from '../../血肉/料.ts';
import { FleshBody } from '../../血肉/肉身.tsx';
import { crownEye, FangCrown } from '../../血肉/獠牙冠.tsx';
import { Spores } from '../../生物/孢子.tsx';
import { Hero } from '../主角.tsx';
import { closeEye, eyeCut, farEye, rageBeat, release, snowballHit, stareBeat, throwerAt } from './镜头.ts';

const { seat } = mountainOn('lookup');
const crownYaw = (Math.atan2(seat[0], seat[1]) * -180) / Math.PI;
const stand = { at: throwerAt, yaw: 172 };
/** 用画面里侧那条胳膊甩（背对镜头时是它的左手），胳膊和雪球都落在它和山之间的空档里；力气比平常大一截 */
const hurl = (film: number): GolemPose => {
  const p = throwPose(film, release), more = 1.35;
  const pitch = p.pitch!.map((x) => x * 1.7) as [number, number, number], twist = -(p.twist ?? 0) * more;
  return { ...p, pitch: [pitch[0], pitch[1], pitch[2] - 14], roll: [twist * 0.12, twist * 0.1, 0], twist, headYaw: 14 - twist * 0.6, left: p.right!, right: p.left!, hop: 0.14 * hitPulse(film, release, 0.25, 0.14) };
};
const hand = stickTip(stand, hurl(release), 'left');
const snow = [greyTint('#ffffff'), greyTint('#e4f1ff'), greyTint('#bcd8fb')] as const;
const way = new THREE.Vector3(...farEye).add(new THREE.Vector3(0, -14, 0)).sub(new THREE.Vector3(...hand));
const eyeOf: V3 = [throwerAt[0] - 0.75, -2.75, 0.55];
const near = Math.hypot(hand[0] - eyeOf[0], hand[1] - eyeOf[1], hand[2] - eyeOf[2]), flightSec = eyeCut - release + 0.06;
/** 出手后 t 秒雪球在哪：离镜头的距离按倒数匀着走，画面上看就是匀速奔过去，不会一出手就缩成一个点 */
const flight = (t: number): V3 => {
  const u = clamp01(t / flightSec) ** 0.9, away = 1 / lerp(1 / near, 1 / (way.length() + near), u), k = clamp01((away - near) / way.length());
  return [hand[0] + way.x * k, hand[1] + way.y * k, hand[2] + way.z * k + away * 0.13 * Math.sin(u * Math.PI)];
};
const seen = (p: V3) => Math.hypot(p[0] - eyeOf[0], p[1] - eyeOf[1], p[2] - eyeOf[2]);
/** 雪球和一路洒下来的雪粒；远了照距离放大，看得见它往哪飞 */
const throwSnow = (film: number) => (put: PutBlock) => {
  const t = film - release, m = new THREE.Matrix4(), at = t < 0 ? stickTip(stand, hurl(film), 'left') : flight(t), grow = (p: V3) => Math.max(0.3, 0.036 * seen(p));
  m.makeRotationFromEuler(new THREE.Euler(t * 22, t * 15, 0.4)).setPosition(...at);
  const big = grow(at);
  put(m, [big, big, big], { tile: 'plainGrey', tint: snow[0], glow: 0.55 });
  if (t < 0) return;
  for (let i = 0; i < 60; i++) {
    const [h, g, k] = [hash2(i, 1, 230), hash2(i, 2, 230), hash2(i, 3, 230)], born = t - 0.01 - 0.17 * h;
    if (born < 0) continue;
    const p = flight(born), age = t - born, wide = grow(p), s = wide * (0.16 + 0.55 * k * k) * (1 - smoothstep(0.08, 0.24, age));
    if (s < 0.004) continue;
    m.makeRotationFromEuler(new THREE.Euler(h * 9 + age * 8, g * 9, k * 9)).setPosition(p[0] + (g - 0.5) * wide * (0.6 + 6 * age), p[1] + (k - 0.5) * wide, p[2] + (h - 0.5) * wide * (0.6 + 6 * age) - 2.4 * age * age);
    put(m, [s, s, s], { tile: 'plainGrey', tint: snow[i % 3]!, glow: 0.4, seed: h });
  }
};
/** 胳膊抡过去带起来的一道雪弧：手刚经过的地方，越早越细，甩完很快散掉 */
const swoosh = (film: number) => (put: PutBlock) => {
  const m = new THREE.Matrix4(), fade = 1 - smoothstep(release + 0.05, release + 0.2, film);
  if (film < release - 0.12 || fade <= 0) return;
  for (let i = 0; i < 26; i++) {
    const back = 0.105 * (i / 26), t = Math.min(film, release + 0.02) - back;
    if (t < release - 0.125) break;
    const p = stickTip(stand, hurl(t), 'left'), h = hash2(i, 1, 236), s = 0.17 * (1 - i / 30) * fade * (0.7 + 0.6 * h);
    m.makeRotationFromEuler(new THREE.Euler(h * 5, h * 3, i)).setPosition(p[0] + (h - 0.5) * 0.08, p[1], p[2] + (h - 0.5) * 0.1);
    put(m, [s, s, s], { tile: 'plainGrey', tint: snow[i % 2]!, glow: 0.5, seed: h });
  }
};
/** 溅在眼珠上的那摊雪：贴着眼球铺开，几道往下淌 */
const splatAt: readonly [number, number] = [-5.4, 2.4];
const splat = (film: number) => (put: PutBlock) => {
  const t = film - snowballHit, m = new THREE.Matrix4();
  if (t < 0) return;
  const cell = 0.62, out = smoothstep(0, 0.07, t), radius = 11.6;
  for (let i = -7; i <= 7; i++) for (let k = -15; k <= 7; k++) {
    const h = hash2(i, k, 231), a = Math.atan2(k, i), d = Math.hypot(i, k) / (3.7 + 1.9 * Math.sin(a * 5 + 1) * (0.4 + 0.6 * hash2(Math.round(a * 3), 1, 232)));
    const run = k < 0 && [-3, 0, 2].includes(i) && -k < 4 + smoothstep(0.1, 1.6, t) * (4 + 6 * hash2(i, 5, 233));
    if (d > out * (0.92 + 0.3 * h) && !run) continue;
    const x = splatAt[0] + i * cell, z = splatAt[1] + k * cell, high = (run ? 0.3 : 1.1 - 0.6 * d) * (0.6 + 0.8 * h), depth = -Math.sqrt(Math.max(radius * radius - x * x - z * z, 1)) + 6;
    m.makeTranslation(x, depth - high / 2, z);
    put(m, [cell * 1.02, Math.max(high, 0.2), cell * 1.02], { tile: 'plainGrey', tint: snow[h > 0.75 ? 2 : h > 0.5 ? 1 : 0], glow: 0.5, seed: h });
  }
};
const powder = [tiles.snow, tiles.snow, tiles.powder, tiles.frost] as const;

const picture: ShotPicture = {
  content: ({ clock: { film }, frame }) => {
    if (film < eyeCut) {
      return (
        <>
          <Hero {...stand} pose={hurl(film)} />
          <FleshBody film={film} stage="lookup" watch={[...stand.at]} />
          <FangCrown film={film} at={seat} yaw={crownYaw} bow={30} gaze={[13, -14]} glow={1.5} pupil={0.45} open={1.12} flare={16} />
          <Ink id={20} weight={1} reach={3} unit={0.3}>
            <BlockCloud capacity={61} write={throwSnow(film)} />
            <BlockCloud capacity={26} write={swoosh(film)} />
          </Ink>
          <Spores film={film} cam={frame.cam} center={[-1.1, 1.5, 2]} size={[9, 8, 6]} count={130} snow={0.45} seed={4} />
        </>
      );
    }
    const t = film - snowballHit, turn = smoothstep(stareBeat - 0.34, stareBeat + 0.06, film);
    // 眨：打中就合上，再一点点睁开；第 3 拍盯过来时瞪得最圆
    const shut = smoothstep(-0.03, 0.09, t) * (1 - smoothstep(0.12, 0.46, t)), sting = hitPulse(film, stareBeat, 0.4, 0.22);
    // 睁开后先往被打的那边瞟一眼
    const glance = smoothstep(0.16, 0.5, t) * (1 - turn);
    const eyeball: V3 = [closeEye[0], closeEye[1] - 4, closeEye[2]], struck: V3 = [eyeball[0] + splatAt[0], eyeball[1] - 5.5, eyeball[2] + splatAt[1]];
    const early = clamp01(-t / 0.05), late = smoothstep(rageBeat - 0.32, rageBeat + 0.1, film), rage = hitPulse(film, rageBeat, 0.45, 0.26);
    return (
      <>
        <FangCrown
          film={film} at={[closeEye[0], closeEye[1] - crownEye[1] - 4, closeEye[2] - crownEye[2]]}
          gaze={[lerp(-30 - 12 * glance, -4, turn), lerp(-14 + 20 * glance, -10, turn)]} pupil={lerp(1.35, 0.5, turn) - 0.32 * late}
          open={Math.max(0.04, 0.96 * (1 - shut) + 0.14 * turn + 0.1 * late + 0.08 * rage)} flare={-6 * shut + 9 * turn + 14 * sting + 15 * late + 16 * rage} glow={1 + 0.7 * sting + 0.9 * rage}
        />
        <Ink id={20} weight={1} reach={6} unit={1}>
          <group position={eyeball}>
            <BlockCloud capacity={345} write={splat(film)} />
          </group>
          {t < 0 && <BlockCloud capacity={1} write={(put) => put(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(film * 30, film * 20, 0)).setPosition(struck[0] - 9 * early, struck[1] - 16 * early, struck[2] - 7 * early), [2.4, 2.4, 2.4], { tile: 'plainGrey', tint: snow[0], glow: 0.6 })} />}
        </Ink>
        <IceBurst at={struck} sec={t} dir={[-0.35, -1, 0.35]} spread={0.95} count={150} speed={[8, 50]} size={[0.22, 1.7]} from={0.8} gravity={22} life={0.85} palette={powder} seed={11} />
      </>
    );
  },
};
export default picture;
