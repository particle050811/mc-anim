// 对射那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维）。飞着的箭和崩开的断箭、红光拉成弓、上天的红箭、地上两个圈在这里；大火球在 对射-火球.tsx。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerpV, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { Glow } from '@库/特效/光片项.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { Arrow, ARROW, arrowShakeDeg } from '@库/物品/箭.tsx';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { ember, hues } from '../../../特效/颜色.ts';
import { bowAt, wandTipAt } from '../她的演出.ts';
import { b, meteorSpot, onGround, starts } from './交接.ts';
import { smashSpots } from './对射-幻影剑.ts';
import { groundSpots, parrySpots } from './对射-特效.ts';
import { BigFire } from './对射-火球.tsx';
import { GroundRune } from './对射-地圈.tsx';
import { arrows, cue, herAt, type Arrow as Shot } from './对射-走位.ts';
import { add, groundY, norm } from './小工具.ts';

/** 这支箭奔哪儿去；没打中的从剑旁边擦过去，一直飞出画 */
const goalOf = (a: Shot): V3 => (a.at === 'blade' ? parrySpots[a.which]! : a.at === 'ground' ? add(groundSpots[a.which]!, 0, 0, 0.02) : a.at === 'sword' ? smashSpots[a.which]! : add(smashSpots[0]!, 0.9, -0.8, 0.5));
const red = hues.red, tail = 1.25;
/** 一支飞着的箭：白热的芯、红的身，箭头一点光；离弦那一下弓口一闪 */
const flight = (a: Shot, t: number): GlowItem[] => {
  const out: GlowItem[] = [], gone = t - a.loose;
  if (gone < 0 || gone > 0.4) return out;
  const start = bowAt(a.loose).mouth;
  if (gone < 0.07) out.push(new Glow(start, undefined, a.at === 'sky' ? 0.75 : 0.42, red.body, 1 - gone / 0.07, 0.5));
  if (a.at === 'sky') return out;
  const goal = goalOf(a), sec = a.hit - a.loose, d = norm([goal[0] - start[0], goal[1] - start[1], goal[2] - start[2]]), k = gone / sec;
  if (k > (a.at === 'miss' ? 1.9 : 1)) return out;
  const head = lerpV(start, goal, k), far = Math.hypot(head[0] - start[0], head[1] - start[1], head[2] - start[2]), butt = add(head, -d[0] * Math.min(tail, far), -d[1] * Math.min(tail, far), -d[2] * Math.min(tail, far)), wake = add(head, -d[0] * Math.min(4, far), -d[1] * Math.min(4, far), -d[2] * Math.min(4, far));
  out.push(new Glow(wake, head, 0.05, red.edge, 0.5, 0), new Glow(butt, head, 0.075, red.body, 1, 0.3), new Glow(butt, head, 0.026, red.core, 1, 1), new Glow(head, undefined, 0.2, red.body, 0.9, 0.6));
  return out;
};
/** 磕开的箭：打着转往外崩 */
const Broken: React.FC<{ t: number; at: V3; sec: number; seed: number }> = ({ t, at, sec, seed }) => {
  const age = t - sec;
  if (age < 0 || age > 0.5) return null;
  const rand = mulberry32(seed), side = rand() < 0.5 ? -1 : 1, v: V3 = [side * (3 + 3 * rand()), -2 - 2 * rand(), 5 + 2.5 * rand()], a = seed + age * (24 + 10 * rand());
  return <Arrow p={[at[0] + v[0] * age, at[1] + v[1] * age, Math.max(groundY + 0.05, at[2] + v[2] * age - 11 * age * age)]} dir={norm([Math.cos(a) * side, 0.35, Math.sin(a)])} />;
};
/** 杖尖那团红光往两头一拉，拉成一张弓 */
const bowLight = (t: number): Ribbon[] => {
  const k = smoothstep01(clamp01((t - cue.bow + 0.13) / 0.12)), fade = 1 - clamp01((t - cue.bow - 0.02) / 0.16);
  if (k <= 0 || fade <= 0) return [];
  const { grip, up, dir } = bowAt(Math.max(t, cue.bow - 0.02)), from = lerpV(wandTipAt(starts.salvo + 0.02), grip, clamp01(k * 1.4)), path = Array.from({ length: 13 }, (_, i): V3 => { const s = (i / 6 - 1) * k; return add(from, up[0] * s * 0.95 - dir[0] * 0.34 * s * s, up[1] * s * 0.95 - dir[1] * 0.34 * s * s, up[2] * s * 0.95 - dir[2] * 0.34 * s * s); });
  return [{ path, width: 0.075, look: 'beam', ...red, alpha: fade, seed: 21, flow: 3, glow: 1.3, spread: undefined, burn: 0, veil: undefined, lift: 0.5 }];
};
/** 上天的那支：一道红光从弓口直着上去，留一会儿再从下往上散 */
const signal = (t: number): Ribbon[] => {
  const age = t - cue.signal;
  if (age < 0 || age > 0.75) return [];
  const { mouth, dir } = bowAt(cue.signal), head = Math.min(30, 62 * age), burn = clamp01((age - 0.2) / 0.55), at = (s: number): V3 => add(mouth, dir[0] * s, dir[1] * s, dir[2] * s);
  return [{ path: [at(0), at(head * 0.33), at(head * 0.66), at(head)], width: [0.05, 0.085, 0.1, 0.12], look: 'beam', ...red, alpha: 1 - 0.4 * burn, seed: 22, flow: 20, glow: 1.4, spread: undefined, burn, veil: undefined, lift: 0.4 }];
};
const spot = onGround(meteorSpot), marked = cue.signal + 0.42;
/** 红箭从天上落下来那一道细光，点着地上的圈 */
const calling = (t: number): Ribbon[] => {
  const age = t - marked + 0.08;
  if (age < 0 || age > 0.8) return [];
  const low = Math.max(0, 1 - age / 0.08) * 22;
  return [{ path: [add(spot, 0, 0, 22), add(spot, 0, 0, (22 + low) / 2), add(spot, 0, 0, low)], width: [0.05, 0.06, 0.07], look: 'beam', ...red, alpha: 0.9 * (1 - clamp01((age - 0.2) / 0.6)), seed: 23, flow: 24, glow: 1.2, spread: undefined, burn: 0, veil: undefined, lift: 0 }];
};
/** 陨石要落的圈一直亮到陨石炸开；火陷阱亮一下就暗下去，留着一点，等到冲起来 */
const Runes: React.FC<{ t: number }> = ({ t }) => {
  const age = t - marked, sec = t - cue.trap, feet = herAt(cue.trap);
  return (
    <>
      {age > 0 && t < b(6, 1) && <GroundRune at={spot} radius={2.5} color={[1, 0.24, 0.14]} glow={(0.62 + 0.9 * Math.exp(-age * 6) + 0.08 * Math.sin(t * 7.4)) * clamp01(age / 0.05)} open={smoothstep01(clamp01(age / 0.3))} spin={t * 0.35} />}
      {sec > 0 && t < b(4, 3.4) && <GroundRune at={[feet[0], feet[1], groundY]} radius={1.35} color={[1, 0.42, 0.1]} glow={0.2 + 1.5 * Math.exp(-sec * 9)} open={smoothstep01(clamp01(sec / 0.12))} spin={-t * 0.6} />}
    </>
  );
};
export const Extra: React.FC<{ t: number }> = ({ t }) => {
  if (t < starts.salvo - 0.05) return null;
  if (t > starts.circle + 0.3) return <Runes t={t} />;
  // 弓在手里的时候，弓身上一层红光：黑弓在黑袍前头看不见
  const held = clamp01((t - cue.bow) / 0.08) * (1 - clamp01((t - cue.swap + 0.03) / 0.05)), bow = held > 0 ? bowAt(t) : undefined;
  const rim: GlowItem[] = bow ? [-1, 1].map((s) => new Glow(bow.grip, add(bow.grip, bow.up[0] * 0.78 * s - bow.dir[0] * 0.24, bow.up[1] * 0.78 * s - bow.dir[1] * 0.24, bow.up[2] * 0.78 * s - bow.dir[2] * 0.24), 0.05, red.body, 0.5 * held, 0.1)) : [];
  return (
    <>
      <GlowQuads items={[...arrows.flatMap((a) => flight(a, t)), ...rim]} />
      <StreamRibbons items={[...bowLight(t), ...signal(t), ...calling(t)]} sec={t} />
      {cue.hits.map((sec, i) => <Broken key={i} t={t} at={parrySpots[i]!} sec={sec} seed={31 + i * 7} />)}
      {arrows.filter((a) => a.at === 'ground' && t >= a.hit && t < a.hit + 1.1).map((a) => { const p = groundSpots[a.which]!, s = bowAt(a.loose).mouth, d = norm([p[0] - s[0], p[1] - s[1], p[2] - s[2]]); return <Arrow key={a.which} p={add(p, -d[0] * ARROW.hitBack, -d[1] * ARROW.hitBack, -d[2] * ARROW.hitBack)} dir={d} shake={arrowShakeDeg(t - a.hit)} />; })}
      {arrows.filter((a) => a.at === 'ground' && t >= a.hit && t < a.hit + 0.7).length > 0 && <GlowQuads items={arrows.filter((a) => a.at === 'ground' && t >= a.hit && t < a.hit + 0.7).map((a) => new Glow(add(groundSpots[a.which]!, 0, 0, 0.12), undefined, 0.3, ember, 0.8 * (1 - (t - a.hit) / 0.7), 0.3))} />}
      <BigFire t={t} tip={wandTipAt(Math.min(t, cue.fire))} /><Runes t={t} />
    </>
  );
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
