// 大招那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维）。
// 两处裂缝、贴地的蓝纹、结界攥碎的骨架、她脚底下那一圈紫光、入鞘炸开又被扇走的烟。几时有、在哪由 大招.ts 定，随时间怎么走在 大招-特效.ts。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { Afterimage } from '@库/特效/残影.tsx';
import { FightingFox } from '../../../角色/酒狐.tsx';
import { Streaks } from '../../../特效/火星条.tsx';
import { StreamRibbons } from '../../../特效/流光.tsx';
import { Rifts } from '../../../特效/裂缝.tsx';
import { cageStateAt } from '../她的结界.ts';
import { finaleBeats } from './大招-时刻.ts';
import { blastPuffs, cageShards, crawl, echoAlpha, echoes, wardRing } from './大招-特效.ts';
import { finale, floorRift, neckRifts } from './大招.ts';

const { burst, click } = finaleBeats, once = [0] as const;
/** 炸开前一刻的结界，断开的骨架从那个样子飞出去 */
const lastCage = (() => { let s: ReturnType<typeof cageStateAt> | undefined; return () => (s === undefined ? (s = cageStateAt(burst - 1e-3)) : s); })();

export const Extra: React.FC<{ t: number }> = ({ t }) => {
  if (t < finale.from || t >= finale.to) return null;
  const trace = crawl(t), ward = wardRing(t);
  return (
    <>
      <Rifts items={[floorRift, ...neckRifts]} sec={t} />
      {echoes.map((e, i) => { const alpha = echoAlpha(e, t); return alpha > 0.01 && <Afterimage key={i} sec={t} lags={once} opacity={alpha} tint="#5ab8ff" tintMix={0.5} render={() => <FightingFox loc={e.loc} yaw={e.yaw} pose={e.pose} hold="both" sheaths={false} />} />; })}
      <Streaks items={cageShards(t >= burst ? lastCage() : null, t)} renderOrder={27} />
      <StreamRibbons items={[...trace.ribbons, ...ward.ribbons]} sec={t} renderOrder={26} />
      <GlowQuads items={trace.glows} renderOrder={27} />
      {/* 烟走真的时间：全场定住的那只钟放开以后要赶半秒，烟跟着它就散得太快 */}
      {t >= click && <ParticleNearFade.Provider value={[2.4, 4.6]}><DustPuffs puffs={blastPuffs} sec={t} /></ParticleNearFade.Provider>}
    </>
  );
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
