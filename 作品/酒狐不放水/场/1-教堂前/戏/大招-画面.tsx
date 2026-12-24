// 大招那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维）。
// 两处裂缝、贴地的蓝纹、结界攥碎的骨架、从脖子跑进地里的紫光、斩线网和入鞘那一下的碎屏。几时有、在哪由 大招.ts 定，随时间怎么走在 大招-特效.ts。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import { clamp01, easeOutCubic, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { SpaceShatter } from '@库/特效/拔刀剑剑技/画面后期.tsx';
import type { JcShatter } from '@库/特效/拔刀剑剑技/次元斩状态.ts';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { Afterimage } from '@库/特效/残影.tsx';
import { FightingFox } from '../../../角色/酒狐.tsx';
import { Streaks } from '../../../特效/火星条.tsx';
import { StreamRibbons } from '../../../特效/流光.tsx';
import { Rifts } from '../../../特效/裂缝.tsx';
import { cageStateAt } from '../她的结界.ts';
import { onGround, perch } from './交接.ts';
import { finaleBeats } from './大招-时刻.ts';
import { blastPuffs, cageShards, crawl, echoAlpha, echoes, netRibbons, wardFlow } from './大招-特效.ts';
import { finale, floorRift, neckRifts } from './大招.ts';

const { burst, click } = finaleBeats, chest: V3 = onGround([perch[0], perch[1], 1.2]);
/** 入鞘那一下，她站的那块画面裂成大片、往外散开，露出原来的样子。不反色。半径留着酒狐那边，碎的只是他身后 */
const shatterAt = (t: number): JcShatter | null => {
  const age = t - click;
  if (age < 0 || age > 0.5) return null;
  return { center: chest, radius: 9.6, crack: clamp01(age / 0.035), open: easeOutCubic(clamp01((age - 0.07) / 0.42)), invert: 0, seed: 163 };
};
const once = [0] as const;
const shotCam = (t: number): Cam => finale.shots.findLast((s) => s.from <= t + 1e-9)!.cam(t);
/** 炸开前一刻的结界，断开的骨架从那个样子飞出去 */
const lastCage = (() => { let s: ReturnType<typeof cageStateAt> | undefined; return () => (s === undefined ? (s = cageStateAt(burst - 1e-3)) : s); })();

export const Extra: React.FC<{ t: number }> = ({ t }) => {
  if (t < finale.from || t >= finale.to) return null;
  const trace = crawl(t), ward = wardFlow(t);
  return (
    <>
      <Rifts items={[floorRift, ...neckRifts]} sec={t} />
      {echoes.map((e, i) => { const alpha = echoAlpha(e, t); return alpha > 0.01 && <Afterimage key={i} sec={t} lags={once} opacity={alpha} tint="#4cc4ff" tintMix={0.88} render={() => <FightingFox loc={e.loc} yaw={e.yaw} pose={e.pose} hold="both" sheaths={false} />} />; })}
      <Streaks items={cageShards(t >= burst ? lastCage() : null, t)} renderOrder={27} />
      <StreamRibbons items={[...trace.ribbons, ...ward.ribbons]} sec={t} renderOrder={26} />
      <StreamRibbons items={netRibbons(t, shotCam(t))} sec={t} renderOrder={28} />
      <GlowQuads items={[...trace.glows, ...ward.glows]} renderOrder={27} />
      {/* 烟走真的时间：全场定住的那只钟放开以后要赶半秒，烟跟着它就散得太快 */}
      {t >= click && <ParticleNearFade.Provider value={[2.4, 4.6]}><DustPuffs puffs={blastPuffs} sec={t} /></ParticleNearFade.Provider>}
      <SpaceShatter shatter={shatterAt(t)} />
    </>
  );
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
