// 核对-冰雪 的画面：每个视图摆好替身，再挂 冰雪/ 的组件。组件都用舞台坐标（决战：泰坦在原点，巨山在 +x），时钟换成成片的。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInCubic, easeOutCubic, lerp } from '@engine/core/数学.ts';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { battleMountain } from '../../地点/舞台表.ts';
import { ShotReel, type SceneProps, type ShotPicture } from '../../手书/放映.tsx';
import { beatAt, beatSec, beatsAt } from '../../手书/节拍.ts';
import { beatSquash, stepAt, sway } from '../../手书/摆动.ts';
import { Ink } from '../../手书/画布.tsx';
import { SnowGolem } from '../../角色/雪傀儡.tsx';
import { walkX } from '../../镜头/漫行机位.ts';
import { clashX } from '../../镜头/S20a-对撞/镜头.ts';
import { pressAt } from '../../镜头/S20b-光束/镜头.ts';
import { sigilAt } from '../../镜头/S21a-雪阵/镜头.ts';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { FrostFloor, FrostRays, IceBurst } from '../../冰雪/碎冰.tsx';
import { IceHits, IceRing, IceRows, type IceHit } from '../../冰雪/冰锥.tsx';
import { Avalanche, ClashPlume } from '../../冰雪/雪崩.tsx';
import { SnowRings } from '../../冰雪/雪浪.tsx';
import { IceCracks, IceLance, SnowSigil } from '../../冰雪/雪阵.tsx';
import { SkyFunnel, SnowSeal, SnowWalls } from '../../冰雪/天塌.tsx';
import { SnowLedge, SnowTrail, StepPuff } from '../../冰雪/踏雪.tsx';
import { checkShots, filmClock } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { fleshBits, fleshMaterial, fleshWave, Ground, groundHeight, Mountain, onMountain, snapToMountain, Spruces, Titan } from './替身.tsx';

const grove: [number, number][] = [[-52, 6], [-58, -14], [-44, 22], [44, -12], [30, 14], [48, 30], [14, 46], [62, -6], [-70, 40], [70, 62], [36, 74], [-20, 70]];
const [mx, my] = battleMountain.base;
const [cx, , cz] = battleMountain.crown;
const foot: V3 = [mx, my, -8];
/** 镜内从第几拍起的 0～1 */
const after = (sec: number, beats: number, dur: number) => clamp01((sec - beats * beatSec) / dur);

const Field: React.FC<{ film: number; flesh?: number; trees?: boolean; children?: React.ReactNode }> = ({ film, flesh = 0.55, trees = true, children }) => (
  <>
    <Ground flesh={flesh} />
    {trees && <Spruces places={grove} />}
    <Mountain at={foot} film={film}>{children}</Mountain>
  </>
);

// S19a：扎在山的迎面。角度是绕山轴的方位，朝泰坦是 180 度，朝镜头约 218 度
const wounds: readonly (readonly [deg: number, z: number, shape: number])[] = [
  [206, 118, 0], [186, 104, 3], [226, 98, 1], [200, 84, 2], [240, 122, 4], [174, 76, 1], [220, 70, 0], [193, 132, 4], [246, 80, 3], [207, 56, 3], [182, 48, 2], [233, 50, 1], [160, 112, 0], [258, 104, 2],
];
const hits: IceHit[] = wounds.map(([degrees, z, shape], i) => {
  const a = (degrees / 180) * Math.PI, at = onMountain(a, z + 8), out: V3 = [Math.cos(a), Math.sin(a), 0.35];
  // 都是泰坦那边射来的，方向和 S18b 环阵里一样朝右；越靠侧面的越往山里拐，不然擦着面进去看不见尖
  const from: V3 = [-mx, -10 + (i % 3) * 8, 40], way: V3 = [at[0] - from[0], at[1] - from[1], at[2] - from[2]], l = Math.hypot(...way);
  const bite = 0.2 + 0.55 * Math.max(0, (degrees - 200) / 50);
  return { at, dir: [way[0] / l - out[0] * bite, way[1] / l - out[1] * bite, way[2] / l - 0.08 * (i % 2)], normal: out, shape, scale: 1, delay: (i % 5) * 0.012 };
});

// S21b：冰枪豁口边上翻出来的一圈冰刺
const crownWounds: IceHit[] = [150, 185, 215, 245, 275, 310].map((degrees, i) => {
  const a = (degrees / 180) * Math.PI;
  return { at: onMountain(a, 150 - (i % 2) * 6), dir: [-Math.cos(a), -Math.sin(a), -1], normal: [Math.cos(a) * 0.8, Math.sin(a) * 0.8, 1], shape: 0, scale: 1.35 };
});
const lanceRoot = (a: number, d: number): V3 => onMountain(a, Math.max(4, 158 - d), 0.4);
const small: [number, number][] = [[-9, 15], [-4, 22], [3, 17], [8, 24], [12, 15], [-14, 24], [0, 31], [17, 28], [-19, 33], [22, 20], [-24, 20]];
const flat = () => 0;

const Walker: React.FC<{ x: number; film: number }> = ({ x, film }) => {
  const a = sway(film), h = sway(film, { delay: 0.05 });
  return (
    <Ink id={5} weight={1} reach={2}>
      <SnowGolem at={[x, 0, 0]} yaw={90} pose={{ pitch: [3 + a * 3, a * 2, h * 2], squash: beatSquash(film), hop: 0.05 * stepAt(film).lift, left: { raise: -38, swing: 24 * a }, right: { raise: -38, swing: -24 * a } }} />
    </Ink>
  );
};
/** 走到第 film 秒为止落过的脚：每拍一步 */
const stepsUntil = (film: number, start: number, at: (film: number) => number) => {
  const last = Math.floor(beatsAt(film) + 1e-3), out: { at: V3; sec: number }[] = [];
  for (let b = last; b > last - 9; b--) {
    const when = beatAt(1) + b * beatSec;
    out.push({ at: [at(Math.max(start - 4, when)), 0, 0], sec: film - when });
  }
  return out;
};

const views: Record<string, React.FC<SceneProps>> = {
  'S01-净雪': ({ clock }) => {
    const start = beatAt(1), x = walkX(clock, start), steps = stepsUntil(clock.film, start, (film) => walkX({ ...clock, film }, start));
    return (
      <>
        <Ground flesh={0} />
        <Spruces places={small} ground={flat} seed={4} />
        <SnowLedge at={[-9, 1.3, -0.5]} long={24} deep={5} height={1} />
        <Walker x={x} film={clock.film} />
        <StepPuff at={[x, -0.1, 0.55]} sec={steps[0]!.sec} />
      </>
    );
  },
  'S03-侵蚀': ({ clock }) => {
    const start = beatAt(3), x = walkX(clock, start), steps = stepsUntil(clock.film, start, (film) => walkX({ ...clock, film }, start));
    return (
      <>
        <Ground flesh={1} />
        <Spruces places={small} ground={flat} seed={4} />
        <SnowTrail steps={steps} />
        <Walker x={x} film={clock.film} />
        <StepPuff at={[x, 0, 0]} sec={steps[0]!.sec} />
      </>
    );
  },
  'S17-泰坦': ({ clock }) => (
    <>
      <Ground flesh={0.86} />
      <Spruces places={grove} />
      <Titan yaw={16} film={clock.film} pose={{ left: { raise: 24, swing: 10 }, right: { raise: 24, swing: 10 }, pitch: [-2, -2, 9] }} />
      <FrostFloor center={[0, 0, 0]} radius={46} grow={0.35 + 0.65 * easeOutCubic(clock.sec / 1.6)} ground={groundHeight} />
      <SnowRings center={[0, 0, 0]} film={clock.film} start={beatAt(17)} ground={groundHeight} lowAt={Math.atan2(-47, 17)} />
      <IceBurst at={[0, 0, 3]} sec={clock.sec} spread={0.8} count={220} speed={[30, 95]} size={[0.5, 3.2]} from={9} life={2.2} />
      <Spindrift at={[0, -14, 0]} film={clock.film} span={52} height={20} size={0.17} swirl={6} count={1300} />
      <NearSnow film={clock.film} />
    </>
  ),
  'S18a-对峙': ({ clock }) => (
    <>
      <Field film={clock.film} />
      <Titan yaw={90} film={clock.film} />
      <IceBurst at={[52, 8, 14]} sec={0.35 + clock.sec * 0.5} dir={[-0.3, 0, 1]} spread={0.7} count={120} speed={[18, 95]} size={[0.6, 4.2]} from={14} gravity={5} seed={21} />
      <Spindrift at={[40, -6, 0]} film={clock.film} span={75} height={34} size={0.3} swirl={9} count={1300} />
      <NearSnow film={clock.film} />
    </>
  ),
  'S18b-环冰': ({ clock }) => (
    <>
      <Field film={clock.film} />
      <Titan yaw={70} film={clock.film} />
      <IceRing center={[-2, 0, 31]} aim={[mx - 20, 0, 74]} film={clock.film} pull={easeOutCubic(after(clock.sec, 1, 0.16))} />
      <Spindrift at={[-6, -16, 0]} film={clock.film} span={60} height={18} size={0.18} swirl={6} count={1000} />
      <NearSnow film={clock.film} />
    </>
  ),
  'S19a-扎满': ({ clock }) => {
    const push = easeOutCubic(after(clock.sec, 1, 0.1));
    return (
      <>
        <Field film={clock.film} trees={false}>
          <IceHits hits={hits} sec={clock.sec + 0.05} push={push} frost={0.45 + 0.35 * easeOutCubic(clock.sec / 0.5) + 0.2 * push} snap={snapToMountain} film={clock.film} />
          {hits.map((h, i) => (i % 2 === 0 ? <IceBurst key={i} at={h.at} sec={clock.sec + 0.04 - h.delay!} dir={h.normal!} spread={0.7} count={34} speed={[14, 60]} size={[0.4, 2.4]} from={2} seed={i + 3} gravity={10} /> : null))}
        </Field>
        <IceRows from={[cx - 118, -34, -4]} to={[cx - 62, -26, -2]} sec={clock.sec + 0.4} width={18} ground={groundHeight} />
        <NearSnow film={clock.film} />
      </>
    );
  },
  'S20a-对撞': ({ clock }) => {
    const shove = easeOutCubic(after(clock.sec, 1, 0.22)) * 9, hit = clock.sec - 0.05;
    const k = lerp(0.9, 1, easeOutCubic(clamp01(clock.sec / 0.07)));
    return (
      <>
        <Ground flesh={0.6} />
        <Spruces places={grove} />
        <Avalanche at={[clashX - 1 + shove, 0, -1]} progress={k} film={clock.film} width={124} height={50} />
        <Avalanche at={[clashX + 1 + shove, 0, -1]} heading={180} progress={k} film={clock.film} width={124} height={48} seed={2} palette={fleshWave} material={fleshMaterial()} bare id={6} />
        <ClashPlume at={[clashX + shove * 0.7, 0, 34]} sec={hit} height={62} lean={-0.35} />
        <ClashPlume at={[clashX + shove * 0.7, 0, 32]} sec={hit} height={56} lean={0.4} seed={9} palette={fleshBits} material={fleshMaterial()} id={7} />
        <NearSnow film={clock.film} />
      </>
    );
  },
  'S21a-雪阵': ({ clock }) => {
    const fall = easeInCubic(after(clock.sec, 0.55, beatSec * 0.62));
    return (
      <>
        <Field film={clock.film} trees={false} />
        <SkyFunnel center={[cx, 0, sigilAt[2] + 6]} film={clock.film} height={60} mouth={330} neck={110} />
        <SnowSigil at={[sigilAt[0], sigilAt[1], sigilAt[2] - 25]} radius={78} unit={1.5} film={clock.film} open={0.45 + 0.55 * easeOutCubic(clock.sec / 0.45)} />
        <IceLance tip={[cx, 0, lerp(sigilAt[2] + 90, cz + 8, fall)]} scale={0.8} glow={0.25} />
        <NearSnow film={clock.film} />
      </>
    );
  },
  'S21b-贯穿': ({ clock }) => (
    <>
      <Field film={clock.film} trees={false}>
        <IceLance tip={[12, -4, 66 - 6 * easeOutCubic(after(clock.sec, 1, 0.12))]} dir={[0.20, 0.04, -1]} scale={0.62} glow={0.2} />
        <IceHits hits={crownWounds} sec={clock.sec + 0.05} frost={1} frostReach={9} snap={snapToMountain} film={clock.film} id={12} bare />
        <IceCracks place={lanceRoot} grow={0.22 + 0.2 * easeOutCubic(clock.sec / 0.3) + 0.58 * easeOutCubic(after(clock.sec, 1, 0.5))} />
        <FrostRays at={[0, 0, 160]} sec={clock.sec} radius={58} dir={[-0.2, -0.4, 0.7]} size={2.4} />
        <IceBurst at={[0, -6, 158]} sec={clock.sec} dir={[-0.2, -0.5, 1]} spread={0.75} count={260} speed={[24, 120]} size={[0.7, 5]} from={12} />
      </Field>
      <NearSnow film={clock.film} />
    </>
  ),
  'S22b-炸断': ({ clock }) => {
    const t = clock.sec + 0.09, shoulder: V3 = [pressAt[0] + 10, pressAt[1] - 4, pressAt[2] + 32];
    return (
      <>
        <Field film={clock.film} trees={false} />
        <Titan at={pressAt} yaw={60} film={clock.film} hide={{ right: true }} pose={{ roll: [-6, -5, -9], left: { raise: 30, swing: -20 } }} />
        <IceBurst at={shoulder} sec={t} dir={[0.35, -1, -0.15]} spread={0.62} count={130} speed={[90, 230]} size={[0.6, 5]} from={5} gravity={9} seed={31} />
        <IceBurst at={shoulder} sec={t} dir={[0.8, 0.1, 0.5]} spread={0.9} count={150} speed={[50, 170]} size={[0.5, 3.4]} from={6} gravity={12} seed={32} />
        <FrostRays at={shoulder} sec={t} radius={46} size={2.2} life={1.1} />
        <NearSnow film={clock.film} />
      </>
    );
  },
  'S24a-天塌': ({ clock }) => (
    <>
      <Field film={clock.film} trees={false} />
      <SkyFunnel center={[cx, 0, cz + 14]} film={clock.film} close={easeInCubic(clock.k)} />
      <SnowWalls center={foot} film={clock.film} close={0.25 + 0.75 * easeInCubic(clock.k)} viewFrom={Math.atan2(-235, -60)} />
      <NearSnow film={clock.film} />
    </>
  ),
  'S24b-埋葬': ({ clock }) => {
    const a = sway(clock.film);
    return (
      <>
        <Ink id={5} weight={1} reach={8} unit={24}>
          <SnowGolem at={[cx - 13, 6, cz + 10 - 41]} yaw={-26} scale={25.6} pose={{ roll: [a, a, a], pitch: [2, 2, 8] }}>
            {[-0.13, 0.13].map((x) => (
              <mesh key={x} position={[x, -0.30, 0.37]}>
                <boxGeometry args={[0.09, 0.05, 0.09]} />
                <meshBasicMaterial color={[2.6, 1.25, 0.35]} />
              </mesh>
            ))}
          </SnowGolem>
        </Ink>
        <SnowSeal at={[cx - 25.5, -20, cz + 9]} toward={[-18, -38, 0]} close={clock.sec / (beatSec * 1.15)} film={clock.film} />
        <NearSnow film={clock.film} />
      </>
    );
  },
};
const pictures: Record<string, ShotPicture> = Object.fromEntries(
  checkShots.map(({ key }) => {
    const View = views[key]!;
    return [key, { content: ({ clock, frame }: SceneProps) => <View clock={filmClock(key, clock)} frame={frame} /> }];
  }),
);

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sec} shots={checkShots} pictures={pictures} />;
});
