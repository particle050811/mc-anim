// 跟着编排自动来的动作声（纯数据、纯函数）：打中、挥刀、剑技、火陨石、旋风、她的杖和蛛腿、她的结界、起跳落地、起冲。各段只排动作，不用自己写这些声音，响度也就在这一处调。
// 每种声是几层叠的，配法在 库/音效/打击音效.ts。连着来的太密会糊成一片，所以同一类隔够 minGap 才出下一声。
import { clamp01 } from '@engine/core/数学.ts';
import { swordArtEvents, type SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { bladeHitHeavy, clashHit, dashWhoosh, jumpLanding, jumpTakeoff, kickHit, mortarBlast, swingWhoosh } from '@库/音效/打击音效.ts';
import { groundY } from '../../地点/教堂外/战场.ts';
import type { HerKey } from '../../角色/亚波伦招式.ts';
import type { FireRock } from '../../特效/火陨石项.ts';
import type { CageBeat } from '../../特效/结界轨.ts';
import type { Whirl } from '../../特效/旋风项.ts';
import { velocity, type PosAt } from './轨.ts';
import type { BladeStage, Blink, Blow, Phantom, SceneSound, Span, Trail } from './戏/类型.ts';

const at = (asset: string, sec: number, peakDb: number, name: string, rate = 1): SceneSound => ({ asset, 在: { sec }, peakDb, name, ...(rate === 1 ? {} : { 速率: rate }) });
/** 隔不够 gap 秒的丢掉（先按时间排好） */
const spaced = <T,>(items: readonly T[], sec: (x: T) => number, gap: number): T[] => {
  const out: T[] = [];
  for (const x of [...items].sort((p, q) => sec(p) - sec(q))) if (!out.length || sec(x) - sec(out[out.length - 1]!) >= gap) out.push(x);
  return out;
};

/** 整类再加减几 dB，嫌大嫌小只动这里。用户没听过，数是 Agent 取的 */
const gain = { clash: -7, hurt: -5, smoke: -13, swing: -11, art: -10, rock: -9, whirl: -8, her: -9, cage: -10, leap: -12, dash: -11, phantom: -15, blink: -12 } as const;

/** 打中。有烟无伤那种只有原版「没造成伤害」那一声，和前面真砍中的拉开 */
export const blowSounds = (blows: readonly Blow[]): SceneSound[] => [
  ...spaced(blows.filter((x) => x.kind !== 'smoke'), (x) => x.t, 0.07).flatMap((x, i) => {
    const strength = clamp01(0.4 + x.strength * 0.4), prefix = `打中${i}-`;
    if (x.kind === 'clash') return clashHit(x.t, { strength, prefix, gainDb: gain.clash });
    return x.who === 'fox' ? kickHit(x.t, { strength, prefix, gainDb: gain.hurt }) : bladeHitHeavy(x.t, { strength, prefix, gainDb: gain.hurt });
  }),
  ...spaced(blows.filter((x) => x.kind === 'smoke'), (x) => x.t, 0.09).map((x, i) => at(`音效/entity.player.attack.nodamage.${(i % 4) + 1}`, x.t, gain.smoke, `无伤${i}`)),
];

/** 挥刀的破风：两把刀一起挥只出一声重的 */
export const swingSounds = (trails: readonly Trail[]): SceneSound[] =>
  spaced(trails, (x) => x.from, 0.1).flatMap((tr, i) => {
    const both = trails.some((x) => x.hand !== tr.hand && Math.abs(x.from - tr.from) < 0.05), heavy = both || tr.weapon === 'infinity';
    return swingWhoosh(tr.from + Math.min(0.1, (tr.to - tr.from) * 0.5), { strength: heavy ? 0.85 : 0.55, heavy, pitch: tr.hand === 'L' ? 'high' : 'mid', prefix: `挥刀${i}-`, gainDb: gain.swing });
  });

/** 同一刻裂开的几团次元斩只响一遍 */
const cutsOf = (arts: readonly SwordArt[]) => spaced(arts.flatMap((a) => (a.kind === 'jc' ? [a.jc] : [])), (x) => x.sec, 0.05);
/** 刀气、次元斩、幻影剑、迅冲斩、转一整圈的圆月。别的月牙跟着刀迹走，刀迹已经有破风，不再出声 */
export const artSounds = (arts: readonly SwordArt[]): SceneSound[] => [
  ...arts.flatMap((a, i): SceneSound[] => {
    if (a.kind === 'jc' && !cutsOf(arts).includes(a.jc)) return [];
    if (a.kind === 'arc') return a.arc.sweepDeg < 360 ? [] : swingWhoosh(a.arc.sec + (a.arc.sweepSec ?? 0) * 0.6, { strength: 1, heavy: true, pitch: 'low', prefix: `圆月${i}-`, gainDb: gain.art + 1 });
    if (a.kind === 'drive') return swingWhoosh(a.drive.sec + 0.05, { strength: 0.8, heavy: true, pitch: 'high', prefix: `刀气${i}-`, gainDb: gain.art });
    if (a.kind === 'jc') return [at('音效/efn.dmc5_jc0', Math.max(0, a.jc.sec - 0.5), gain.art, `次元斩起${i}`), at('音效/efn.dmc5_jc1', a.jc.sec, gain.art + 3, `次元斩${i}`), at('音效/efn.yamato_in', a.jc.sec, gain.art + 2, `合锷${i}`)];
    if (a.kind === 'rapid') return dashWhoosh(a.rapid.sec, { strength: 0.8, prefix: `迅冲${i}-`, gainDb: gain.art });
    return [];
  }),
  ...spaced(swordArtEvents(arts.filter((a) => a.kind === 'swords' || a.kind === 'rapid')).filter((e) => e.what.includes('扎') || e.what.includes('炸')), (e) => e.sec, 0.08)
    .map((e, i) => at(`音效/item.trident.hit_ground.${(i % 4) + 1}`, e.sec, gain.art - 4, `幻影剑${i}`, 1.25)),
];

type Landed = Extract<BladeStage, { how: 'stuck' | 'wing' }>;
/** 一把幻影剑的每一次飞：几时出手、几时到、扎在什么上（没扎上的是 undefined） */
export const flightsOf = (p: Phantom): { from: number; until: number; onto?: Landed }[] => p.stages.flatMap((s, i) => {
  if (s.how !== 'fly') return [];
  const next = p.stages[i + 1], until = next?.from ?? p.end;
  return [{ from: s.from, until, ...(next?.how === 'stuck' || next?.how === 'wing' ? { onto: next } : {}) }];
});
/** 幻影剑：出手一声破风、扎上一声、碎一声玻璃。一齐出手的几把隔开几十毫秒才出下一声，听得出不止一把 */
export const phantomSounds = (items: readonly Phantom[]): SceneSound[] => {
  const loud = items.filter((p) => !p.quiet), flights = loud.flatMap(flightsOf);
  return [
    ...spaced(flights, (f) => f.from, 0.04).map((f, i) => at(`音效/item.trident.throw.${(i % 2) + 1}`, f.from, gain.phantom - 2, `剑出手${i}`, 1.45)),
    ...spaced(flights.filter((f) => f.onto), (f) => f.until, 0.04).flatMap((f, i) => [at(`音效/item.trident.hit_ground.${(i % 4) + 1}`, f.until, gain.phantom + 1, `剑扎上${i}`, 1.3), ...(f.onto!.how === 'wing' ? [at(`音效/epicfight.entity.hit.blade.${(i % 3) + 1}`, f.until, gain.phantom - 1, `剑扎翅膀${i}`, 1.15)] : [])]),
    ...spaced(loud.filter((p) => (p.gone ?? 'shatter') === 'shatter'), (p) => p.end, 0.04).map((p, i) => at(`音效/block.glass.break.${(i % 3) + 1}`, p.end, gain.phantom, `剑碎${i}`, 1.5)),
  ];
};
/** 瞬步：人走那一刻一声短促的位移，到的那一刻一声晶石 */
export const blinkSounds = (items: readonly Blink[]): SceneSound[] => items.filter((k) => !k.quiet).flatMap((k, i) => [at('音效/epicfight.sfx.entity_move', Math.max(0, k.out - 0.04), gain.blink, `瞬步走${i}`, 1.5), at(`音效/block.amethyst_block.break.${(i % 4) + 1}`, k.in, gain.blink - 3, `瞬步到${i}`, 1.35)]);

/** 火陨石：一路呼呼地烧过来，劈开、落地那一下呼声就停；劈开是石头裂，落地是一声闷炸 */
export const rockSounds = (rocks: readonly FireRock[]): SceneSound[] =>
  spaced(rocks, (r) => r.from, 0.12).flatMap((r, i) => {
    const big = clamp01(r.size / 3), end = r.cutAt ?? r.to, out: SceneSound[] = [{ ...at('音效/诡厄巫法/goety.fire_projectile_fly.1', Math.max(0, end - 0.7), gain.rock - 3 + 3 * big, `陨石来${i}`, 0.85), end: { sec: end + 0.05 }, fadeOutSec: 0.12 }];
    if (r.cutAt !== undefined) return [...out, at(`音效/block.basalt.break.${(i % 5) + 1}`, r.cutAt, gain.rock + 2, `陨石裂${i}`, 0.7), at('音效/诡厄巫法/goety.hell_blast_impact.1', r.cutAt + 0.02, gain.rock - 1, `陨石炸${i}`, 1.1)];
    const p = r.at(r.to);
    return p[2] - r.size / 2 > (r.ground ?? groundY) + 1 ? out : [...out, ...mortarBlast(r.to, { distance: 'mid', strength: 0.35 + 0.5 * big, prefix: `陨石落${i}-`, gainDb: gain.rock })];
  });

/** 裹着酒狐的旋风：起来时一阵猛的，后面垫着 */
export const whirlSounds = (whirls: readonly Whirl[]): SceneSound[] =>
  spaced(whirls, (w) => w.from, 0.4).flatMap((w, i) => [
    at('音效/诡厄巫法/goety.updraft_blast.1', w.from, gain.whirl, `旋风起${i}`),
    ...Array.from({ length: Math.max(0, Math.floor((w.to - w.from) / 1.1)) }, (_, k) => at(`音效/诡厄巫法/goety.wind.${((i + k) % 4) + 1}`, w.from + 0.5 + k * 1.1, gain.whirl - 5, `旋风${i}-${k}`)),
  ]);

/** 她近身的招式：招式名 → 到位那一刻出什么声 */
const herSound: Partial<Record<string, (t: number, prefix: string) => SceneSound[]>> = {
  sweepEnd: (t, prefix) => swingWhoosh(t - 0.04, { heavy: true, pitch: 'low', prefix, gainDb: gain.her }),
  slamEnd: (t, prefix) => [...swingWhoosh(t - 0.08, { heavy: true, pitch: 'low', prefix, gainDb: gain.her }), at('音效/epicfight.sfx.slam_light', t, gain.her + 1, `${prefix}砸`), at('音效/block.deepslate_bricks.break.2', t + 0.02, gain.her - 3, `${prefix}裂`, 0.7)],
  butt: (t, prefix) => swingWhoosh(t - 0.03, { pitch: 'low', prefix, gainDb: gain.her }),
  push: (t, prefix) => [at('音效/诡厄巫法/goety.wind_blast.1', t - 0.02, gain.her, `${prefix}气浪`)],
  stomp: (t, prefix) => [at('音效/block.deepslate_bricks.break.1', t, gain.her - 1, `${prefix}拄地`, 0.75), at('音效/诡厄巫法/goety.rumble.1', t, gain.her - 5, `${prefix}隆`)],
  legStab: (t, prefix) => [at('音效/诡厄巫法/goety.whip_swing.1', t - 0.05, gain.her - 2, `${prefix}腿`, 0.85), at('音效/诡厄巫法/goety.impale', t, gain.her - 3, `${prefix}刺`)],
  legShield: (t, prefix) => [at('音效/item.shield.block.2', t, gain.her - 2, `${prefix}挡`, 0.8)],
};
export const herMoveSounds = (moves: readonly HerKey[]): SceneSound[] =>
  // 摆住不动的第二个关键点和上一个是同一招，不再响一遍
  spaced(moves.filter((m, i) => typeof m.pose === 'string' && herSound[m.pose] && moves[i - 1]?.pose !== m.pose), (m) => m.t, 0.1).flatMap((m, i) => herSound[m.pose as string]!(m.t, `她${i}-`));

/** 她的结界：念一声张开、往杖尖一吸、甩出去、罩下来砸地、从外面收紧。切开那一下不出声：它落在世界斩出刀那一刻，那儿要先静后响 */
export const cageSounds = (beats: readonly CageBeat[]): SceneSound[] => beats.flatMap(({ kind, sec, size }, i): SceneSound[] => {
  const layer = (asset: string, db: number, what: string, rate = 1) => at(`音效/${asset}`, sec, gain.cage + db, `结界${i}-${what}`, rate);
  switch (kind) {
    case 'open': return [layer('诡厄巫法/goety.apostle_cast_spell.1', 0, '念'), layer('诡厄巫法/goety.wall_erupt.1', -3, '张开', 0.7)];
    case 'gather': return [{ ...layer('irons_spellbooks.spell.gust.charge', 0, '收'), end: { sec: sec + size }, fadeOutSec: 0.04 }];
    case 'throw': return [layer('诡厄巫法/goety.heavy_woosh.1', 0, '甩'), layer('诡厄巫法/goety.wraith_fire', -4, '火')];
    case 'land': return [layer('诡厄巫法/goety.wall_erupt.1', 0, '罩', 0.85), layer('cataclysm.heavy_smash', -4, '砸')];
    case 'snap': return [layer('诡厄巫法/goety.wall_spawn.1', -2, '收紧'), layer('block.chain.hit.3', -5, '绷', 0.6)];
    case 'split': return [];
  }
});

/** 起跳、落地、起冲：从走位里认。cuts 是直接换位置的时刻，不当成跳过去、冲过去 */
export const bodySounds = (foxAt: PosAt, only: readonly Span[], cuts: readonly number[]): SceneSound[] => {
  const out: SceneSound[] = [], dt = 1 / 120;
  let [leaps, dashes] = [0, 0];
  for (const [from, to] of only) {
    let airborne = foxAt(from)[2] - groundY > 0.3, fall = 0, fast = false, lastDash = -1;
    for (let t = from; t < to; t += dt) {
      if (cuts.some((c) => Math.abs(t - c) < 0.05)) { airborne = foxAt(t + 0.05)[2] - groundY > 0.3; fast = true; continue; }
      const h = foxAt(t)[2] - groundY, v = velocity(foxAt, t), run = Math.hypot(v[0], v[1]);
      if (!airborne && h > 0.3) {
        airborne = true;
        if (v[2] > 7) out.push(...jumpTakeoff(t - 0.03, { strength: clamp01(v[2] / 40), prefix: `起跳${leaps}-`, gainDb: gain.leap }));
      }
      if (airborne) fall = Math.min(fall * 0.98, v[2]);
      if (airborne && h < 0.08) {
        airborne = false;
        if (fall < -7) out.push(...jumpLanding(t, { strength: clamp01(-fall / 45), prefix: `落地${leaps}-`, gainDb: gain.leap }));
        leaps++;
        fall = 0;
      }
      if (!fast && run > 32 && t - lastDash > 0.5) { out.push(...dashWhoosh(t - 0.05, { strength: clamp01(run / 70), prefix: `起冲${dashes++}-`, gainDb: gain.dash })); lastDash = t; }
      fast = run > (fast ? 20 : 32);
    }
  }
  return out;
};
