// 世界斩那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（血条）。裂开的世界在 场景.tsx 里换场地，不在这里。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '@engine/core/数学.ts';
import { guiScale, YaBoLunHealthBar } from '@库/界面/战斗界面.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { Monolith, MonolithLink } from '../../../物品/黑曜石柱.tsx';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { BrokenHalo } from '../劈开/碎光环.tsx';
import { cutLine } from '../劈开/白线.ts';
import { BreakingWall } from '../劈开/法术碎.tsx';
import { OpeningBurst } from '../劈开/裂开那一下.tsx';
import { healthAt, shotAt } from '../全场.ts';
import { b } from './交接.ts';
import { groundY } from './小工具.ts';
import { armorCut, backAt, engulfWidth, haloAt, herSpot, lineAt, lineGlow, pillarCut, shotFrom, swallowed } from './世界斩.ts';

/** 白线立在哪一列：出刀那一镜在酒狐身后、西边林子前头；她那一镜立在她身前；收刀那一镜从酒狐身后看，立在正东天边 */
const lineAtX = (t: number) => (t < shotFrom.pillar ? -24 : t < shotFrom.sheathe ? herSpot[0] - 0.95 : 420);
const Line: React.FC<{ t: number }> = ({ t }) => {
  const glow = lineGlow(t);
  if (glow <= 0) return null;
  const rig = shotAt(t).cam(t), wide = engulfWidth(t), x = lineAtX(t), y = herSpot[1], z = groundY + herSpot[2];
  // 镜头还在地底下的时候，那条线由 PillarCut 画
  if (rig.pos[2] < groundY) return null;
  const items: GlowItem[] = cutLine(rig, t, { from: x, glow, px: t < lineAt + 0.05 ? 3 : 1.7 });
  // 光漫出来盖住她：竖着一道，中间最亮，边上软
  if (wide > 0) items.push({ a: [x, y, z - 30], b: [x, y, z + 40], w: wide, color: [0.86, 0.93, 1], alpha: 1, hot: 1 }, { a: [x, y, z - 30], b: [x, y, z + 40], w: wide * 0.62, color: [1, 1, 1], alpha: 1, hot: 1 }, { a: [x, y, z - 30], b: [x, y, z + 40], w: wide * 2.1, color: [0.25, 0.42, 1], alpha: 0.5, hot: 0 });
  return <GlowQuads items={items} />;
};
/** 地底：白线从洞顶劈到湖里，正穿过柱子；柱子对半开、往两边倒，断口上的紫光慢慢熄；链子从柱头断开，断头被抽着往上走，一直抽到她脚底下 */
const cutY = -pillar.z, top = pillar.y + pillar.height;
const PillarCut: React.FC<{ t: number }> = ({ t }) => {
  if (t < shotFrom.pillar || t >= shotFrom.sheathe) return null;
  const age = t - pillarCut, feet = groundY + herSpot[2] + 0.05, items: GlowItem[] = [], flash = age < 0 ? 0 : 0.22 + 0.9 * Math.exp(-age / 0.09);
  if (flash > 0 && t < backAt - 0.12) for (const [w, alpha, hot] of [[0.016, 1, 1], [0.09, 0.5, 0], [0.42, 0.2, 0]] as const) items.push({ a: [pillar.x - 0.75, cutY, -40], b: [pillar.x - 0.75, cutY, groundY - 0.02], w: w * (1 + 2 * Math.exp(-Math.max(0, age) / 0.06)), color: [0.66, 0.8, 1], alpha: alpha * Math.min(1, flash), hot });
  // 断头：先弹起来一截，再一路抽上去
  const tail = age < 0 ? top : lerp(top, feet, clamp01(age / (armorCut - pillarCut)) ** 1.7);
  if (age >= 0) {
    const r = mulberry32(5);
    for (let i = 0; i < 90; i++) {
      const v: V3 = [(r() - 0.6) * 7, (r() - 0.5) * 9, (r() - 0.3) * 8], life = 0.3 + 0.7 * r(), from = pillar.y + r() * 5.6;
      if (age > life) continue;
      const go = (x: number) => 0.3 * (1 - Math.exp(-x / 0.3)), at = (x: number): V3 => [pillar.x - 0.3 + v[0] * go(x), cutY + v[1] * go(x), from + v[2] * go(x) - 2.5 * x * x];
      items.push({ a: at(Math.max(0, age - 0.04)), b: at(age), w: 0.018 + 0.02 * r(), color: [0.74, 0.36, 1], alpha: 1 - age / life, hot: 0.5 });
    }
  }
  const split = age < 0 ? 0 : 0.36 * (1 - Math.exp(-age / 0.42));
  return (
    <>
      {age >= 0 && t < backAt && <group position={[pillar.x, cutY, pillar.y]}><Monolith sec={t} split={split} glow={0.25 + 1.5 * Math.exp(-age / 0.22)} /></group>}
      {age >= 0 && t < armorCut && <MonolithLink from={[pillar.x, cutY, tail]} to={[herSpot[0], herSpot[1], feet]} sec={t * (1 + 2 * age)} strength={1 + 0.8 * Math.exp(-age / 0.15)} />}
      <GlowQuads items={items} />
    </>
  );
};
const Halo: React.FC<{ t: number }> = ({ t }) => { const h = haloAt(t); return h && <BrokenHalo {...h} />; };
export const Extra: React.FC<{ t: number }> = ({ t }) => (t < b(33) ? null : <><Line t={t} /><BreakingWall t={t} /><OpeningBurst t={t} /><PillarCut t={t} /><Halo t={t} /></>);

/** 她的血条：光盖住她的时候才亮出来（先让人看清脸），白线正好从中间穿过去，光一收它断成两半，各自歪着滑走、暗掉。停在几成就是几成，不归零 */
const barSpan = [swallowed - 0.32, shotFrom.sheathe] as const, barCut = swallowed + 0.04;
const CutBar: React.FC<{ t: number }> = ({ t }) => {
  if (t < barSpan[0] || t >= barSpan[1]) return null;
  const width = 1280, apart = Math.max(0, t - barCut), go = 1 - Math.exp(-apart / 0.28), dark = 1 - 0.92 * clamp01(apart / 0.62), bar = <YaBoLunHealthBar width={width} s={guiScale} healthRatio={healthAt(t)} opacity={clamp01((t - barSpan[0]) / 0.06)} />;
  return (
    <>
      {([-1, 1] as const).map((s) => (
        <div key={s} style={{ position: 'absolute', inset: 0, clipPath: s < 0 ? `inset(0 ${width / 2}px 0 0)` : `inset(0 0 0 ${width / 2}px)`, transform: `translate(${s * (150 * go + 60 * apart)}px, ${(s < 0 ? 8 : 34) * go + 70 * apart * apart}px) rotate(${s * 7 * go}deg)`, transformOrigin: `${width / 2 + s * 120}px 60px`, filter: `brightness(${dark})`, opacity: Math.min(1, dark * 1.6) }}>{bar}</div>
      ))}
    </>
  );
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = ({ t }) => <CutBar t={t} />;
