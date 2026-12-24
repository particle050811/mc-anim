// 停在半空的那一墙法术跟着世界一起断：南北两半各跟着自己那半边世界走，离切口近的先碎，一发发往外灭。贴着酒狐的那一圈尖的，刀一出去就碎。
// 法术自己怎么画在 戏/蓄势-法术阵.tsx，这里只定每一发几时碎、碎成什么样。
import React from 'react';
import { mulberry32 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { unmoved } from '../../../地点/下界剖面/姿态.ts';
import { Carry } from '../../../地点/下界剖面/剖面.tsx';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { slashSpot } from '../戏/交接.ts';
import { SpellWall } from '../戏/蓄势-法术阵.tsx';
import { focus, wall, type WallSpell } from '../戏/蓄势-法术阵项.ts';
import { lineAt, openAt, slashAt, southPose, worldCut } from '../戏/世界斩.ts';

const cutY = -pillar.z;
const far = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** 出刀那一镜的镜头就架在这一圈里：贴着它的几发不画，不然是糊在镜头上的几块颜色 */
const lens = worldCut.shots[0]!.cam(slashAt).pos, onLens = (s: WallSpell) => far(s.at, lens) < 2.5;
/** 停在她身后的只有出刀那一镜看得见：刀光从那边扫过去，当场劈碎；偏南的几发全在框外，不画，免得碎开的光蹭在画面左沿 */
const behindHer = (s: WallSpell) => s.at[0] < slashSpot[0];
/** 长在地上的几发占着一圈地（没放大时的半径，格；没写的按 2.6）。圈子跨过刀口的，地一裂开就碎，免得悬在裂口上空 */
const footprint: Record<string, number> = { trident_storm: 6.2, biting: 3.6, shredding: 9 };
const astride = (s: WallSpell) => s.kind === 'stand' && Math.abs(s.at[1] - cutY) < (footprint[s.id] ?? 2.6) * s.size;
const breakAt = new Map(wall.map((s) => {
  const late = mulberry32(s.seed)();
  // 光束是她一口气撑着的，线一穿过她就全灭；流星雨自带一片暗红的云，地狱天上不能有云（用户 12-23），世界一裂它先没
  return [s, onLens(s) ? -Infinity : s.id === 'meteor_shower' ? openAt : far(s.at, focus) < 4.3 ? slashAt + 0.01 + 0.012 * late : behindHer(s) ? (s.at[1] < cutY ? -Infinity : slashAt + 0.06 + 0.04 * late) : s.kind === 'beam' ? lineAt + 0.05 * late : astride(s) ? openAt + 0.03 * late : openAt + 0.07 + Math.abs(s.at[1] - cutY) * 0.03 + 0.12 * late] as const;
}));
/** 最后一发也碎完、散完的时刻 */
export const wallGone = Math.max(...breakAt.values()) + 0.75;

const tints: Record<string, Rgb> = {
  fireball: [1, 0.52, 0.16], lavaball: [1, 0.42, 0.10], bombardment: [1, 0.5, 0.15], fire_breath: [1, 0.5, 0.15], flame_strike: [1, 0.45, 0.12], eruption: [1, 0.45, 0.1], meteor_shower: [1, 0.5, 0.18],
  soul_bolt: [0.3, 0.95, 0.9], ghost_fire: [0.3, 0.95, 0.9], ice_spike: [0.62, 0.88, 1], ice_storm: [0.62, 0.88, 1], iceology: [0.62, 0.88, 1], frost_breath: [0.62, 0.88, 1], sword: [0.6, 0.95, 1], water_jet: [0.25, 0.55, 1], electrocute: [0.3, 0.6, 1], bouncy_bubble: [0.3, 0.6, 1], trident_storm: [0.35, 0.8, 0.9],
  poison_dart: [0.55, 1, 0.3], overgrowth: [0.45, 0.9, 0.3], biomine: [0.6, 1, 0.3], surging: [1, 0.86, 0.35], shocking: [1, 0.9, 0.5], leeching: [1, 0.25, 0.25], killing: [1, 0.2, 0.25], wither_skull: [0.5, 0.5, 0.9], smack_stone: [0.8, 0.52, 0.3], quaking: [0.8, 0.55, 0.35],
};
const violet: Rgb = [0.78, 0.4, 1];
/** 一发碎开：一小把带色的亮片往外崩，往离开切口的那边多一点，慢下来、暗掉 */
const shardsOf = (s: WallSpell, t: number): Glow[] => {
  const age = t - breakAt.get(s)!;
  if (age < 0 || age > 0.75) return [];
  const r = mulberry32(s.seed * 7 + 5), color = tints[s.id] ?? violet, near = far(s.at, focus) < 4.3, n = near ? 12 : 30, side = Math.sign(s.at[1] - cutY) || 1, reach = near ? 0.5 : 1, out: Glow[] = [];
  if (age < 0.09) out.push(new Glow(s.at, undefined, (near ? 0.34 : 1.5) * (0.5 + age * 8), color, 0.9 * (1 - age / 0.09), 0.8));
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, z = r() * 2 - 1, q = Math.sqrt(1 - z * z), speed = (4 + 13 * r() ** 2) * reach, life = 0.28 + 0.45 * r(), v: V3 = [Math.cos(a) * q * speed, Math.sin(a) * q * speed + side * 3.5 * reach, z * speed + 1.5], width = (0.022 + 0.05 * r()) * (near ? 0.22 : 1);
    if (age > life) continue;
    // 出去得快，马上被空气拖慢
    const go = (x: number) => 0.16 * (1 - Math.exp(-x / 0.16)), at = (x: number): V3 => [s.at[0] + v[0] * go(x), s.at[1] + v[1] * go(x), s.at[2] + v[2] * go(x) - 3 * x * x];
    out.push(new Glow(at(Math.max(0, age - 0.035)), at(age), width, color, (1 - age / life) ** 1.4, 0.55));
  }
  return out;
};
const spellFade = [1.4, 3.2] as const;
export const BreakingWall: React.FC<{ t: number }> = ({ t }) => {
  if (t < slashAt || t >= wallGone) return null;
  const alive = (s: WallSpell) => t < breakAt.get(s)!, south = southPose(t);
  const half = (side: 1 | -1) => (
    <Carry pose={side > 0 ? unmoved : south}>
      {/* 出刀那一镜背景全黑，弹体外面那圈柔光会像挂着一颗发雾的月亮，不要 */}
      <SpellWall t={t} side={side} alive={alive} halo={t < openAt ? 0 : 1} />
      <GlowQuads items={wall.filter((s) => (s.at[1] >= cutY ? 1 : -1) === side).flatMap((s) => shardsOf(s, t))} nearFade={[0.5, 1.2]} />
    </Carry>
  );
  return <ParticleNearFade.Provider value={spellFade}><nearFadeContext.Provider value={spellFade}>{half(1)}{half(-1)}</nearFadeContext.Provider></ParticleNearFade.Provider>;
};
