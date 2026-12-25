// 殿内·仪式：她举着杖在施法，史蒂夫四仰八叉飘在一圈紫阵上头；门外两点眼光一亮，她手一停、脸一沉，回头看是谁搅局；阵灭了，史蒂夫啪地掉地上，她转过身张开翅膀，化烟。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, rad } from '@engine/core/数学.ts';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import type { Stance } from '../../../角色/亚波伦招式.ts';
import { mixWing } from '../../../角色/亚波伦翅膀.ts';
import { Lamp } from '../../../特效/逐帧件.ts';
import { b } from './交接.ts';
import { cue } from './开头-走位.ts';
import { behindBack, crownBlink, face, floorZ, hackles, scuff, sfx, sprawl, toFox, turned, turning, vanishSounds, veilAt, type HallCut, type SteveLying } from './殿内-共用.ts';
import { add, cam, progress, row, spline } from './小工具.ts';

/** 手一停；头顶那只眼转过去；回头；对上；阵灭、人往下掉；着地；转过身；杖顿地；人没了 */
const when = { halt: cue.lit + 0.06, crown: cue.lit + 0.03, turn: 2.84, met: b(1, 1), out: 3.0, thud: 3.17, round: 3.18, tap: b(1, 2.5), gone: 3.8 } as const;
const center: V3 = [41.7, -31.3, floorZ], stand: V3 = [43.3, -32.2, floorZ], way = 30, home = toFox(stand);
const at = () => stand;

// ── 阵和飘着的人 ──
const float = (t: number) => (t < when.out ? 0.62 + 0.05 * Math.sin(t * 4.2) - 0.05 * progress(t, when.halt, when.out) : 0.57 * (1 - progress(t, when.out, when.thud) ** 2));
const steve = (t: number): SteveLying => {
  const s = t - when.thud, bounce = s > 0 && s < 0.2 ? Math.sin((Math.PI * s) / 0.2) : 0, slack = t < when.out ? 1 : 1 - progress(t, when.out, when.thud), sway = 4 * Math.sin(t * 5) * slack;
  const head = 118 + 10 * (Math.min(t, when.out) - cue.hall), [x, y] = [-Math.sin(rad(head)), Math.cos(rad(head))];
  return { at: add(center, -0.94 * x, -0.94 * y, 0.13 + float(t) + 0.05 * bounce), head, pose: { ...sprawl, armR: -16 * slack + 12 * bounce, armL: -16 * slack + 12 * bounce, legR: -10 * slack + 9 * bounce, legL: -10 * slack + 9 * bounce + sway, headPitch: 14 * slack - 20 * (1 - slack) } };
};
const violet: Rgb = [0.62, 0.22, 1], pale: Rgb = [0.86, 0.6, 1];
/** 阵亮几成：手一停就开始闪，灭的那一下先亮一下 */
const power = (t: number) => (t >= when.out ? Math.exp(-(t - when.out) * 26) * 1.4 : t < when.halt ? 1 : 0.68 + 0.27 * Math.sin(t * 40));
const circle = (t: number): GlowItem[] => {
  const k = power(t);
  if (k < 0.02) return [];
  const turnBy = (Math.min(t, when.halt) - cue.hall) * 1.5 + 0.3 * Math.max(0, t - when.halt), on = (r: number, a: number): V3 => add(center, r * Math.cos(a), r * Math.sin(a), 0.04);
  const ring = (r: number, n: number, w: number, color: Rgb) => row(n, (i) => new Glow(on(r, (i / n) * Math.PI * 2), on(r, ((i + 1.02) / n) * Math.PI * 2), w, color, 0.5 * k, 0.12, 0));
  const star = row(6, (i) => new Glow(on(1.42, turnBy + rad(60 * i)), on(1.42, turnBy + rad(60 * i + 120)), 0.035, violet, 0.5 * k, 0.15, 0));
  // 往上飘的光点，绕着人转
  const motes = row(26, (i) => { const u = (t * 0.9 + i * 0.381) % 1, a = i * 2.4 + t * 1.6, r = 1.45 - 0.4 * u; return new Glow(add(on(r, a), 0, 0, 1.5 * u), undefined, 0.05, pale, Math.sin(Math.PI * u) * clamp01(k), 0.5, 0); });
  return [...ring(1.55, 40, 0.05, violet), ...ring(1.42, 40, 0.03, pale), ...ring(0.62, 24, 0.035, violet), ...star, ...motes, new Glow(add(center, 0, 0, 0.3), undefined, 1.5, violet, 0.16 * k, 0, 0)];
};

// ── 她 ──
const turn = {
  crown: turning([when.crown, way], [when.crown + 0.18, home]), /* 念咒时低头看着飘着的人，手一停抬起脸来 */ head: turning([when.halt - 0.02, 46], [when.halt + 0.1, 22], [when.turn, 22], [when.turn + 0.18, home - 34], [when.round, home - 34], [when.round + 0.2, home]),
  chest: turning([when.turn + 0.03, way], [when.turn + 0.22, way + 40], [when.round + 0.02, way + 40], [when.round + 0.24, home]), feet: turning([when.round + 0.04, way], [when.round + 0.3, home]),
};
const facing = turned(turn, crownBlink(when.crown, when.met));
/** 右手举杖过头顶，左手掌心朝下压在人上头，一下一下地托 */
const cast = (k: number): Stance => ({ torso: { bend: 2 + 3 * k, turn: 6 }, look: [0, -10], hand: [0.54, 0.16, 1.5 + 0.06 * k], axis: [0.42, 0.1, 0.9], slide: 0.1, elbow: [0.9, -0.3, -0.5], left: [-0.3, 0.52, 1.2 + 0.14 * k], elbowL: [-1, -0.2, -0.3], legs: [8, 12, -8, 12], wings: 'half' });
const halted: Stance = { ...cast(0.4), torso: { bend: 0, turn: 6 }, look: [0, -4], left: [-0.34, 0.44, 1.18], wings: mixWing('half', hackles, 0.3) };
const annoyed: Stance = { ...halted, look: [0, -3], hand: [0.5, 0.16, 1.3], axis: [0.2, 0.1, 0.97], slide: 0, left: [-0.42, 0.24, 1.0], wings: mixWing('half', hackles, 0.6) };
const squared: Stance = { ...behindBack, torso: { bend: -2 }, look: [0, -2], hand: [0.5, 0.2, 1.12], axis: [0.08, 0.05, 1], slide: -0.2, wings: 'full' };
const tapped: Stance = { ...squared, torso: { bend: 6 }, look: [0, -4], hand: [0.5, 0.24, 0.8], wings: mixWing('folded', 'full', 0.5) };

export const chanting: HallCut = {
  her: {
    at, yaw: turn.feet,
    moves: [
      { t: 0, pose: facing((t) => cast(0.5 + 0.5 * Math.sin(t * 9))) }, { t: when.halt, pose: facing((t) => cast(0.5 + 0.5 * Math.sin(t * 9))) }, { t: when.halt + 0.1, pose: facing(halted), ease: 'out' }, { t: when.turn, pose: facing(halted) }, { t: when.turn + 0.2, pose: facing(annoyed) }, { t: when.round, pose: facing(annoyed) },
      { t: when.round + 0.28, pose: facing(squared) }, { t: when.tap - 0.05, pose: facing({ ...squared, hand: [0.5, 0.22, 1.2] }) }, { t: when.tap, pose: facing(tapped), ease: 'out' }, { t: cue.yard, pose: facing(tapped) },
    ],
    faces: [{ t: 0, face: face({ lid: 0.3, look: [0, -0.8], slant: 2 }) }, { t: when.halt, face: face({ lid: 0.05, look: [0, 0] }), sec: 0.06 }, { t: when.halt + 0.12, face: face({ lid: 0.4, look: [-1, 0], slant: 10, mouth: 'frown' }), sec: 0.08 }],
  },
  steve,
  shots: [{ name: '0-02 教堂里', from: cue.hall, cam: spline([[cue.hall, cam([38, -4, 13.4], [42.05, -33, 10.42], 7.2)], [cue.yard, cam([38.2, -4.4, 13.3], [42.05, -33, 10.45], 6.7)]]) }],
  // 切到台阶以外：台阶、栏杆在镜头和人中间
  near: () => 22.6, met: when.met, gone: when.gone, dim: 0.6, indoor: 0.14,
  lights: (t) => [new Lamp([44.6, -28.6, 13], '#ffc4a4', 40, 11), new Lamp(add(center, 0.3, 0.6, 0.7), '#a850ff', 24 * power(t), 7)],
  puffs: [...veilAt(stand, when.tap), ...scuff(add(center, 0, 0, 0), when.thud, 9301, 14)], glows: circle,
  sounds: [
    sfx('entity.evoker.prepare_attack.2', cue.hall, -20, '施法', 0.8, 0.7), sfx('block.amethyst_block.hit.3', cue.lit, -18, '眼睛亮', 0.7), sfx('item.armor.equip_generic.5', when.turn + 0.05, -20, '回头', 0.9), sfx('block.beacon.deactivate', when.out - 0.04, -18, '阵灭', 1.7, 0.5),
    sfx('entity.player.small_fall', when.thud, -12, '掉地上', 0.85), sfx('create.funnel_flap.2', when.round + 0.1, -19, '张翅', 0.9), ...vanishSounds(when.tap),
  ],
};
