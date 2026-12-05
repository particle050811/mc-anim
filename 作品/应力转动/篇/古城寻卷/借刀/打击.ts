// 古城借刀的打中效果：戏里每一下打中（HitEvent，全场.ts 换成了故事秒）按种类、强度配一整套打中（库/特效/打中计划.ts 的 planHitBurst：闪光、火星、灯、带亮边的冲击环、震屏、碎屑），
// 爆炸另配一整套（库/特效/爆炸计划.ts）。打中要有空间扭曲和声音（用户 12-01）；声音在 声音.ts 按同一张表配。强度分档同 tierOf：< 0.8 轻、< 1.5 中、< 2.5 重、≥ 2.5 终结。
// 种类：slash 刀砍、kick/punch 拳脚（打在监守者身上换幽匿青火星和碎屑）、parry 刀磕箭（给了刀刃和箭速走 交锋.ts 的 planParry：火花沿刀刃一溜、箭弹飞）、
// clash 刀对爪拳（planClash）、cleave 刀劈炮弹（planCleave）、impale 箭扎进监守者（planImpale）、shield 打护盾（只是一下打中；要裂、要碎记 shieldHits，见 护盾.ts）、
// wall/land/hammer 砸地撞墙（不给反色帧、屏幕裂纹：那两样只给打人最重的几下）；boom 音爆、explosion 爆炸的样子归 音爆.ts、爆炸计划.ts，这里只给扭曲和震屏。
// 火星落地弹要地面高：从打中点往法线那边挪 0.6 格再往下找动作区方块的第一格实心（找不到就不弹，火星落进地面被深度挡住）。纯函数（引了方块格资产）。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp } from '@engine/core/数学.ts';
import { explosionFx, type ExplosionPlan } from '@库/特效/爆炸计划.ts';
import { boostRingShocks, type BoostShockRingSpec } from '@库/特效/高速观感计划.ts';
import { shockEndSec, shockPresets, type Shock } from '@库/特效/冲击扭曲状态.ts';
import { planHitBurst, type HitBurstKind, type HitBurstPlan } from '@库/特效/打中计划.ts';
import { planCleave, planClash, planImpale, planParry, type DeflectedArrow } from '@库/特效/交锋.ts';
import { vCross, vLen, vMad, vNorm, vScale } from '@库/特效/向量.ts';
import { impactDurationSec, type Impact } from '@库/特效/震屏.ts';
import { actionAreaBlocks } from '../../../地点/古城4x/动作区方块.ts';
import { G4, toGame4 } from '../../../地点/古城4x/古城4x坐标.ts';
import { allHits, beats, woolAt, type Placed } from './戏/全场.ts';
import type { HitEvent } from './戏/类型.ts';

/** burst：这一下的整套打中（画面交给 HitBursts、hitBurstLights、invertFrameAt、ScreenCracks）；shocks、impacts 已经含 burst 的那份；deflected：刀磕飞的箭；boostRing：火箭跳定向推冲气环 */
export type HitFx = { hit: Placed<HitEvent>; burst?: HitBurstPlan; shocks: Shock[]; impacts: Impact[]; explosion?: ExplosionPlan; boostRing?: BoostShockRingSpec; deflected?: DeflectedArrow; end: number };

// 古城地面高低不平（深板岩砖地里夹着低一格的坑、幽匿块），落点四周半格各取一列、取最高的那个面；比打中点高半格以上的：旁边那几列是墙，不算；
// 正下方那一列人就在那里，只能是正碎的那格（撞进横梁），接着往下找。
// sec（故事秒）给了就把那一刻地上的羊毛也算实心（羊毛不在方块格里，古城画面另画）。方块格是没碎过的原样：比打中点高不到半格的面，
// 多半那一格已经碎了（落进自己砸的坑底），地面就取打中点
export const groundUnder = (at: V3, normal: V3, sec?: number): number | undefined => {
  const blocks = actionAreaBlocks();
  const wool = sec === undefined ? [] : [...woolAt(sec).placed, ...woolAt(sec).growing.map((g) => g.w)];
  const solid = (x: number, y: number, z: number) => blocks.solidAt(x, y, z) || wool.some((c) => c[0] === x && c[1] === y && c[2] === z);
  const probe = vMad(at, normal, 0.6);
  const tops = ([[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]] as const).flatMap(([dx, dy]) => {
    const [gx, gy, gz] = toGame4([probe[0] + dx, probe[1] + dy, probe[2]]);
    const x = Math.floor(gx), z = Math.floor(gz);
    for (let y = Math.floor(gy); y >= Math.floor(gy) - 24; y--) {
      if (!solid(x, y, z)) continue;
      const top = G4(0, y + 1, 0)[2];
      if (top <= at[2] + 0.05) return [top];
      if (top <= at[2] + 0.5) return [at[2]];
      if (dx !== 0 || dy !== 0) return [];
    }
    return [];
  });
  return tops.length ? Math.max(...tops) : undefined;
};

// 打在监守者身上：打中点离它脚底水平 1 格内、高 0.3～3 格（原版碰撞箱 0.9 × 2.9；脚边砸地那种不算）
const onWarden = (h: Placed<HitEvent>) => {
  const w = beats[h.seg].warden?.(h.t);
  if (!w) return false;
  const up = h.at[2] - w.p[2];
  return Math.hypot(h.at[0] - w.p[0], h.at[1] - w.p[1]) < 1 && up > 0.3 && up < 3;
};

const burstKindOf = (h: Placed<HitEvent>): HitBurstKind | null => {
  switch (h.kind) {
    case 'parry':
      return 'parry';
    case 'clash':
      return 'clash';
    case 'cleave':
      return 'cleave';
    case 'impale':
      return 'warden';
    case 'slash':
      return onWarden(h) ? 'warden' : 'blade';
    case 'kick':
    case 'punch':
      return onWarden(h) ? 'warden' : 'strike';
    case 'shield':
      return 'shield';
    case 'hammer':
      return onWarden(h) ? 'warden' : 'impact';
    case 'wall':
    case 'land':
      return 'impact';
    case 'boom':
    case 'explosion':
      return null;
  }
};

// 身子落地、撞墙、砸地（impact 那一种）闪光整组压到四成、灯压一半：打中点就在人身上，原大的白热闪光把人整个吞掉，灯离墙半格把撞的那块照成一片白（复看甲 12-03：1552 黄叛落地、1639 撞墙、1679 撞柱）；
// 这几下的分量靠尘、裂纹、碎块、震屏，不靠光。刀、招架、拳脚的不动；单下要改的给 look.flash、look.light
const IMPACT_FLASH = 0.4;
const IMPACT_LIGHT = 0.5;

const fxOf = (h: Placed<HitEvent>, i: number): HitFx => {
  const s = h.strength;
  const sec = h.story;
  const seed = 900 + i * 7;
  const kind = burstKindOf(h);
  let fx: Omit<HitFx, 'hit' | 'end'>;
  if (kind) {
    const dir = vNorm(h.dir ?? [0, 0, -1]);
    const normal = vScale(dir, -1);
    const ground = groundUnder(h.at, normal, sec);
    let burst: HitBurstPlan;
    let deflected: DeflectedArrow | undefined;
    if (h.kind === 'parry' && h.blade && h.arrowVel) {
      const p = planParry({ sec, contact: h.at, bladeRoot: h.blade.root, bladeTip: h.blade.tip, arrowVel: h.arrowVel, strength: s, deflect: h.deflect, ground, seed, ...(h.look?.light ? { light: h.look.light } : {}) });
      burst = p.burst;
      deflected = p.arrow;
    } else if (h.kind === 'clash') burst = planClash({ sec, contact: h.at, push: h.push ?? dir, strength: s, ground, seed }).burst;
    else if (h.kind === 'cleave') {
      const sweep = vNorm(h.sweep ?? dir);
      const side = vCross(sweep, [0, 0, 1]);
      burst = planCleave({ sec, at: h.at, sweep, cutNormal: h.cutNormal ?? (vLen(side) > 1e-3 ? vNorm(side) : [1, 0, 0]), strength: s, ground, seed });
    } else if (h.kind === 'impale') burst = planImpale({ sec, at: h.at, dir, strength: s, ground, seed }).burst;
    else burst = planHitBurst({ kind, at: h.at, sec, strength: s, dir, normal, ground, seed, ...(kind === 'impact' ? { invert: false, cracks: false, flash: IMPACT_FLASH, light: { scale: IMPACT_LIGHT } } : {}), ...h.look });
    const shockK = h.look?.shock;
    const shocks = shockK === undefined ? burst.shocks : burst.shocks.map((x) => ({ ...x, strength: (x.strength ?? 1) * shockK, chroma: (x.chroma ?? 0.12) * shockK, blur: (x.blur ?? 0) * shockK, rim: (x.rim ?? 0) * shockK }));
    fx = { burst, shocks, impacts: burst.impacts, deflected };
  } else if (h.kind === 'explosion') {
    // look.size 给了：火、烟、火星、扭曲、震屏按它，炸坑照强度算的那么大（碎哪几格、振动、尖啸链照旧）；look.tier === 'mountain' 启用爆山级巨坑与多尺度飞石
    const auto = clamp(1.4 * s, 2, 6);
    const size = h.look?.size ?? auto;
    const crater = h.look?.crater !== undefined ? h.look.crater : h.look?.tier === 'mountain' ? undefined : h.look?.size !== undefined ? 0.7 * auto : undefined;
    const plan = explosionFx({
      at: h.at,
      sec,
      size,
      seed,
      ...(h.look?.tier !== undefined ? { tier: h.look.tier } : {}),
      ...(crater !== undefined ? { crater } : {}),
      ...(h.look?.verticalScale !== undefined ? { verticalScale: h.look.verticalScale } : {}),
      ...(h.look?.rimTilt !== undefined ? { rimTilt: h.look.rimTilt } : {}),
      ...(h.look?.smoke === false ? { smoke: false } : {}),
      ...(h.look?.light?.scale !== undefined ? { light: h.look.light.scale } : {}),
      ...(h.look?.trails !== undefined ? { trails: h.look.trails } : {}),
      ...(h.look?.embers !== undefined ? { embers: h.look.embers } : {}),
    });
    const rb = h.look?.rocketBoost;
    const boostRing: BoostShockRingSpec | undefined = rb
      ? {
          sec,
          at: h.at,
          dir: rb.dir,
          radius: rb.radius ?? clamp(size * 1.45, 5.2, 8.5),
          rings: rb.rings ?? 3,
          intensity: rb.intensity ?? 1,
          ...(rb.light !== undefined ? { light: rb.light } : {}),
          style: rb.style ?? 'rocket',
          seed: seed + 131,
        }
      : undefined;
    fx = {
      shocks: boostRing ? [...plan.shocks, ...boostRingShocks([boostRing])] : plan.shocks,
      impacts: plan.impacts,
      explosion: plan,
      ...(boostRing ? { boostRing } : {}),
    };
  } else {
    // 音爆打到、吼声推出去：一圈色散重的环、震屏（音爆本身的光和管子在 音爆.ts）；look.ring 给了亮边，环看得见
    const ring = h.look?.ring;
    const ringShape = { ...(ring?.sphereSec !== undefined ? { sphereSec: ring.sphereSec } : {}), ...(ring?.sphereFrac !== undefined ? { sphereFrac: ring.sphereFrac } : {}), ...(ring?.ringSec !== undefined ? { ringSec: ring.ringSec } : {}) };
    fx = { shocks: [{ ...shockPresets.heavy, at: h.at, sec, radius: ring?.radius ?? clamp(1.6 * s, 0.5, 9), chroma: 0.18, ...(ring?.rim ? { rim: ring.rim, rimColor: [0.78, 0.96, 1] as const } : {}), ...ringShape }], impacts: [{ sec, strength: clamp(0.01 * s, 0.003, 0.035), dir: h.dir, seed }] };
  }
  const end = Math.max(sec + 0.5, fx.burst?.end ?? 0, ...fx.shocks.map(shockEndSec), ...fx.impacts.map((m) => m.sec + impactDurationSec(m)), fx.explosion ? sec + 4 : 0);
  return { hit: h, ...fx, end };
};

export const allHitFx: readonly HitFx[] = allHits.map(fxOf);
/** 故事秒 t 还在演的打中效果（提前 1 帧取，命中那一帧要算进去） */
export const hitFxAt = (t: number) => allHitFx.filter((f) => f.hit.story <= t + 1 / 120 && t < f.end);
