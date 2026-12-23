// 世界斩那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（血条）。裂开的世界、大全景在 场景.tsx 里换场地，不在这里。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '@engine/core/数学.ts';
import { guiScale, YaBoLunHealthBar } from '@库/界面/战斗界面.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { MonolithLink } from '../../../物品/黑曜石柱.tsx';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { BrokenHalo } from '../劈开/碎光环.tsx';
import { cutLine } from '../劈开/白线.ts';
import { BreakingWall } from '../劈开/法术碎.tsx';
import { OpeningBurst } from '../劈开/裂开那一下.tsx';
import { healthAt, shotAt } from '../全场.ts';
import { b, toCut } from './交接.ts';
import { groundY } from './小工具.ts';
import { engulfWidth, haloAt, lineAt, lineGlow, openAt, outsideSpan, pillarCut, pillarSpan, southPose } from './世界斩.ts';

/** 白线立在哪一列：出刀那一镜在她身后、西边林子前头，后两镜立在亚波伦身前，都不被树和人挡断 */
const lineAtX = (t: number) => (t < b(33, 1) ? -24 : toCut.her[0] - 0.95);
const Line: React.FC<{ t: number }> = ({ t }) => {
  const glow = lineGlow(t);
  if (glow <= 0) return null;
  const rig = shotAt(t).cam(t), wide = engulfWidth(t), x = lineAtX(t), z = groundY + toCut.her[2];
  const items: GlowItem[] = cutLine(rig, t, { from: x, glow, px: t < lineAt + 0.05 ? 3 : 1.7 });
  // 光漫出来盖住她：竖着一道，中间最亮，边上软
  if (wide > 0) items.push({ a: [x, toCut.her[1], z - 30], b: [x, toCut.her[1], z + 40], w: wide, color: [0.86, 0.93, 1], alpha: 1, hot: 1 }, { a: [x, toCut.her[1], z - 30], b: [x, toCut.her[1], z + 40], w: wide * 0.62, color: [1, 1, 1], alpha: 1, hot: 1 }, { a: [x, toCut.her[1], z - 30], b: [x, toCut.her[1], z + 40], w: wide * 2.1, color: [0.25, 0.42, 1], alpha: 0.5, hot: 0 });
  return <GlowQuads items={items} />;
};
/** 地底那一镜：白线从洞顶劈到湖里，正穿过柱子；紫线当中断开，上半截抽回洞顶、下半截缩回柱子里，崩出一把紫火星 */
const cutY = -pillar.z, top = pillar.y + pillar.height;
const PillarCut: React.FC<{ t: number }> = ({ t }) => {
  if (t < pillarSpan[0] || t >= pillarSpan[1]) return null;
  const age = t - pillarCut, gone = clamp01(age / 0.16), mid = -1.6, flash = age < -0.1 ? 0 : age < 0 ? 1 : Math.exp(-age / 0.09), y = cutY + southPose(t).move[1] * 0.5, items: GlowItem[] = [];
  if (flash > 0.02) for (const [w, alpha, hot] of [[0.02, 1, 1], [0.12, 0.5, 0], [0.5, 0.22, 0]] as const) items.push({ a: [pillar.x - 0.75, y, -40], b: [pillar.x - 0.75, y, 8], w: w * (1 + 2 * clamp01(age / 0.1)), color: [0.6, 0.76, 1], alpha: alpha * flash, hot });
  // 断口上还亮着的紫边：两半柱子各一道，慢慢熄
  if (age >= 0) {
    const r = mulberry32(5), k = 0.25 + 0.75 * Math.exp(-age / 0.5);
    for (const [z0, z1] of [[pillar.y, top]] as const) for (const cy of [cutY, cutY + southPose(t).move[1]]) items.push({ a: [pillar.x - 0.44, cy, z0], b: [pillar.x - 0.44, cy, z1], w: 0.03, color: [0.72, 0.36, 1], alpha: k, hot: 0.6 }, { a: [pillar.x - 0.44, cy, z0], b: [pillar.x - 0.44, cy, z1], w: 0.16, color: [0.45, 0.10, 1], alpha: 0.4 * k, hot: 0 });
    for (let i = 0; i < 70; i++) {
      const v: V3 = [(r() - 0.6) * 7, (r() - 0.5) * 9, (r() - 0.35) * 8], life = 0.3 + 0.6 * r(), from = pillar.y + r() * 5.6;
      if (age > life) continue;
      const go = (x: number) => 0.3 * (1 - Math.exp(-x / 0.3)), at = (x: number): V3 => [pillar.x - 0.3 + v[0] * go(x), y + v[1] * go(x), from + v[2] * go(x) - 2.5 * x * x];
      items.push({ a: at(Math.max(0, age - 0.04)), b: at(age), w: 0.018 + 0.02 * r(), color: [0.74, 0.36, 1], alpha: 1 - age / life, hot: 0.5 });
    }
  }
  // 湖面上飘起来的火星
  const e = mulberry32(17);
  for (let i = 0; i < 90; i++) { const x = pillar.x - 6 + e() * 18, dy = (e() - 0.5) * 18, up = 1 + e() * 2.2, h = (t * up + e() * 14) % 14; items.push({ a: [x, cutY + dy + Math.sin(t + i) * 0.3, -19 + h], b: [x, cutY + dy + Math.sin(t + i) * 0.3, -18.96 + h], w: 0.018 + 0.03 * e(), color: [1, 0.42, 0.08], alpha: Math.min(1, h * 0.7) * (1 - h / 14), hot: 0 }); }
  return (
    <>
      {gone < 1 && <MonolithLink from={[pillar.x, y, top]} to={[pillar.x, y, lerp(age < 0 ? 4 : mid, top + 0.02, gone)]} sec={t} strength={1 + gone} />}
      {age >= 0 && gone < 1 && <MonolithLink from={[pillar.x, y, lerp(mid, 3.9, gone)]} to={[pillar.x, y, 4]} sec={t} strength={1 + gone} />}
      <GlowQuads items={items} />
    </>
  );
};
const Halo: React.FC<{ t: number }> = ({ t }) => {
  const h = haloAt(t);
  if (!h) return null;
  const deep = t < pillarSpan[1];
  return <BrokenHalo at={h.at} age={h.age} yaw={deep ? 90 : 60} scale={deep ? 0.9 : 1} spread={deep ? 0.8 : 1} bright={deep ? 0.95 : 0.8} />;
};
export const Extra: React.FC<{ t: number }> = ({ t }) => (t < b(33) ? null : <><Line t={t} /><BreakingWall t={t} /><OpeningBurst t={t} /><PillarCut t={t} /><Halo t={t} /></>);

/** 她的血条：光盖住她的时候才亮出来（先让人看清脸），白线正好从中间穿过去，世界一裂它也断成两半，各自歪着滑走、暗掉。停在几成就是几成，不归零 */
const barSpan = [b(33, 1) + 0.22, outsideSpan[0]] as const;
const CutBar: React.FC<{ t: number }> = ({ t }) => {
  if (t < barSpan[0] || t >= barSpan[1]) return null;
  const width = 1280, apart = Math.max(0, t - openAt), go = 1 - Math.exp(-apart / 0.28), dark = 1 - 0.92 * clamp01(apart / 0.62), bar = <YaBoLunHealthBar width={width} s={guiScale} healthRatio={healthAt(t)} opacity={clamp01((t - barSpan[0]) / 0.06)} />;
  return (
    <>
      {([-1, 1] as const).map((s) => (
        <div key={s} style={{ position: 'absolute', inset: 0, clipPath: s < 0 ? `inset(0 ${width / 2}px 0 0)` : `inset(0 0 0 ${width / 2}px)`, transform: `translate(${s * (150 * go + 60 * apart)}px, ${(s < 0 ? 8 : 34) * go + 70 * apart * apart}px) rotate(${s * 7 * go}deg)`, transformOrigin: `${width / 2 + s * 120}px 60px`, filter: `brightness(${dark})`, opacity: Math.min(1, dark * 1.6) }}>{bar}</div>
      ))}
    </>
  );
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = ({ t }) => <CutBar t={t} />;
