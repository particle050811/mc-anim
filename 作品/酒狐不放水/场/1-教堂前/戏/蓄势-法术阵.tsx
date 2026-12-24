// 法术墙 `SpellWall`：把 蓄势-法术阵项.ts 里那几十发一起画出来，给场里的秒就是这一刻的样子，停拍以后几乎不动。世界斩要从中间劈开它，用 side 只画停在南边或北边的那一半，各套一层组往两边推。
// 起手的那一圈阵在 蓄势-起手阵.tsx。
// 每一发先从停住的样子倒推：在它自己那份缩小了的坐标里算一条从阵飞到终点的路，找出飞到位是第几刻，再按「几时出手、几时停」定它走多快。放大多少倍都从阵里出来、停在写好的那一点。
// 法术自己的弹体、粒子照模组原样；外面另加一条流光带的拖尾和一圈柔光，把几十种法术并成一道浪。
import React, { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { beforeProject } from '@engine/core/稳定排序.ts';
import { png } from '@engine/model/贴图.ts';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { blossomPath } from '@库/法术/演出/法术/blossoming.元.ts';
import { bombardmentShots } from '@库/法术/演出/法术/bombardment.元.ts';
import { bubblePath } from '@库/法术/演出/法术/bouncy_bubble.元.ts';
import { cyclonePath } from '@库/法术/演出/法术/cyclone.元.ts';
import { electrocutePath } from '@库/法术/演出/法术/electrocute.元.ts';
import { fireballShots } from '@库/法术/演出/法术/fireball.元.ts';
import { iceSpikePath } from '@库/法术/演出/法术/ice_spike.元.ts';
import { iceStormPath } from '@库/法术/演出/法术/ice_storm.元.ts';
import { lavaBombShots } from '@库/法术/演出/法术/lavaball.元.ts';
import { magicBoltPath } from '@库/法术/演出/法术/magic_bolt.元.ts';
import { poisonDartPath } from '@库/法术/演出/法术/poison_dart.元.ts';
import { razorWindPath } from '@库/法术/演出/法术/razor_wind.元.ts';
import { smackStonePath } from '@库/法术/演出/法术/smack_stone.元.ts';
import { steamShots } from '@库/法术/演出/法术/steaming.元.ts';
import { starfallShocks } from '@库/法术/演出/法术/stellar.元.ts';
import { surgeShots } from '@库/法术/演出/法术/surging.元.ts';
import { magicSwordPath } from '@库/法术/演出/法术/sword.元.ts';
import { witherSkullShots } from '@库/法术/演出/法术/wither_skull.元.ts';
import { soulBeamPath } from '@库/法术/演出/法术/灵魂束.元.ts';
import { trajectoryPos, type Trajectory } from '@库/法术/演出/零件/弹道.ts';
import { voidShockPos } from '@库/法术/演出/零件/甲/虚空震.ts';
import { SpellPerformance } from '@库/法术/演出/注册表.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { vAdd, vLen, vMad, vNorm, vScale, vSub } from '@库/特效/向量.ts';
import diamondSword from 'asset:贴图/法术/minecraft/item/diamond_sword';
import { Monolith } from '../../../物品/黑曜石柱.tsx';
import { pillar } from '../../../地点/教堂外/战场.ts';
import type { Hue } from '../../../特效/斩光.ts';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { apollyonAt } from '../全场.ts';
import { wandTipAt } from '../她的演出.ts';
import { b, slashSpot } from './交接.ts';
import { groundY } from './小工具.ts';
import { beamReach, settled, strays, wall, wallSec, type Beam, type Flyer, type Slab, type Stander, type WallSpell } from './蓄势-法术阵项.ts';
import { focus, shotFrom, stopAt } from './蓄势-机位.ts';
import { CastCircles, fromWand, mouthAt } from './蓄势-起手阵.tsx';

// ── 弹体走的路 ──
/** 一发里的一颗：出手后第几刻生出来、生出来后第几刻在哪 */
type Track = { from: number; at: (tick: number) => V3 };
const onPath = (path: Trajectory, from = 0): Track => ({ from, at: (n) => trajectoryPos(path, n) as unknown as V3 });
const shots = (list: readonly { launchTick: number; trajectory: Trajectory }[]) => list.map((s) => onPath(s.trajectory, s.launchTick));
const tracksOf: Record<string, (from: V3, target: V3, seed: number) => Track[]> = {
  soul_bolt: (f, t) => [onPath(soulBeamPath(f, t))],
  magic_bolt: (f, t) => [onPath(magicBoltPath(f, t))],
  sword: (f, t) => [onPath(magicSwordPath(f, t).trajectory)],
  ice_spike: (f, t) => [onPath(iceSpikePath(f, t).trajectory)],
  poison_dart: (f, t) => [onPath(poisonDartPath(f, t).trajectory)],
  smack_stone: (f, t) => [onPath(smackStonePath(f, t).trajectory)],
  blossoming: (f, t) => [onPath(blossomPath(f, t).trajectory)],
  razor_wind: (f, t) => [onPath(razorWindPath(f, t))],
  electrocute: (f, t) => [onPath(electrocutePath(f, t))],
  bouncy_bubble: (f, t) => [onPath(bubblePath(f, t).trajectory)],
  ice_storm: (f, t) => [onPath(iceStormPath(f, t))],
  cyclone: (f, t) => [onPath(cyclonePath(f, t))],
  fireball: (f, t, s) => shots(fireballShots(f, t, s)),
  lavaball: (f, t, s) => shots(lavaBombShots(f, t, s)),
  wither_skull: (f, t, s) => shots(witherSkullShots(f, t, s)),
  bombardment: (f, t, s) => shots(bombardmentShots(f, t, s)),
  steaming: (f, t, s) => shots(steamShots(f, t, s)),
  surging: (f, t) => shots(surgeShots(f, t)),
  stellar: (f, t, s) => starfallShocks(f, s).map((x) => ({ from: x.launchTick, at: (n) => voidShockPos(x, t, n) as unknown as V3 })),
};

// ── 颜色和拖尾 ──
const hue = (core: string, body: string, edge: string): Hue => ({ core: rgb(core), body: rgb(body), edge: rgb(edge) });
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
const colors = {
  fire: hue('#fff3c0', '#ff8a24', '#c81e04'),
  soul: hue('#eaffff', '#3ff0e2', '#046a86'),
  arcane: hue('#ffe9ff', '#c24dff', '#5a08d0'),
  ice: hue('#ffffff', '#9fe2ff', '#2a7ff0'),
  storm: hue('#fffdea', '#ffd84a', '#c87a08'),
  water: hue('#e6faff', '#358dff', '#0a30d8'),
  venom: hue('#f4ffcc', '#86ff3e', '#1a7a10'),
  blood: hue('#ffe6dc', '#ff3434', '#8c0010'),
  void: hue('#ffe4ff', '#ff5af0', '#7a04a0'),
  wither: hue('#c8ccff', '#5a5cb0', '#1c1440'),
  wind: hue('#ffffff', '#d6ecf4', '#6a8aa0'),
  stone: hue('#ffe2b0', '#c07a3c', '#5a240c'),
} as const satisfies Record<string, Hue>;
/** 拖尾什么质感、半宽几格、拖多少秒；halo 弹体外面那圈柔光的半径 */
type Style = { color: Hue; look: Ribbon['look']; width: number; sec: number; halo: number };
const style = (color: Hue, look: Ribbon['look'], width: number, sec: number, halo: number): Style => ({ color, look, width, sec, halo });
const styles: Record<string, Style> = {
  soul_bolt: style(colors.soul, 'comet', 0.16, 0.4, 0.8),
  magic_bolt: style(colors.arcane, 'comet', 0.26, 0.55, 1.1),
  sword: style(colors.ice, 'comet', 0.09, 0.22, 0.4),
  ice_spike: style(colors.ice, 'comet', 0.1, 0.26, 0.5),
  poison_dart: style(colors.venom, 'comet', 0.12, 0.4, 0.55),
  smack_stone: style(colors.stone, 'fire', 0.2, 0.35, 0.7),
  blossoming: style(colors.void, 'comet', 0.12, 0.45, 0.5),
  razor_wind: style(colors.wind, 'wind', 0.3, 0.3, 0),
  electrocute: style(colors.water, 'comet', 0.24, 0.35, 1),
  bouncy_bubble: style(colors.water, 'comet', 0.16, 0.35, 0.6),
  ice_storm: style(colors.ice, 'wind', 0.5, 0.45, 1.4),
  cyclone: style(colors.wind, 'wind', 0.45, 0.4, 0.9),
  fireball: style(colors.fire, 'fire', 0.15, 0.35, 0.6),
  lavaball: style(colors.fire, 'fire', 0.36, 0.45, 1.5),
  wither_skull: style(colors.wither, 'comet', 0.2, 0.4, 0.6),
  bombardment: style(colors.fire, 'fire', 0.14, 0.26, 0.4),
  steaming: style(colors.wind, 'comet', 0.1, 0.24, 0.4),
  surging: style(colors.storm, 'comet', 0.12, 0.3, 0.6),
  stellar: style(colors.void, 'comet', 0.1, 0.3, 0.5),
};

/** 弹体放大了，撒在后面的碎屑不跟着放大这么多：雪花、毒点、附魔字一大就盖住人 */
const grains: Record<string, number> = { ice_spike: 0.4, poison_dart: 0.35, sword: 0.18, ice_storm: 0.7 };

const beamHues: Record<string, Hue> = { corruption: colors.arcane, water_jet: colors.water, leeching: colors.blood, sonic_boom: colors.soul, killing: colors.blood, shocking: colors.ice, fire_breath: colors.fire, frost_breath: colors.ice, wind_blast: colors.wind };
const hueOf = (s: Flyer | Beam): Hue => (s.kind === 'beam' ? beamHues[s.id]! : styles[s.id]!.color);

// ── 倒推 ──
/** 弹体瞄的是目标脚底上 0.9 格 */
const chest = 0.9;
/** 瞄到停的地方后面几格（没放大时），停住以前绝不会打中什么 */
const overshoot = 2.6;
/** 飞来的路：从阵里散出去，弯着收拢，末了冲着酒狐。at 走到几成时在哪，along 那一刻往哪飞 */
type Route = { length: number; at: (k: number) => V3; along: (k: number) => V3 };
const routeOf = (wand: V3, spell: { at: V3; turn: number }): Route => {
  const p = spell.at, gap = vLen(vSub(wand, p)), straight = vNorm(vSub(p, wand)), inward = vNorm(vAdd(vScale(straight, 1 - spell.turn), vScale(vNorm(vSub(focus, p)), spell.turn)));
  const late = vMad(p, inward, -0.4 * gap), early = vMad(wand, vNorm(vAdd(vNorm(vSub(late, wand)), [0, 0, 0.22])), 0.3 * gap);
  late[2] = Math.max(groundY + 0.5, late[2]);
  const point = (u: number): V3 => { const w = 1 - u; return vAdd(vAdd(vScale(wand, w ** 3), vScale(early, 3 * w * w * u)), vAdd(vScale(late, 3 * w * u * u), vScale(p, u ** 3))); };
  const steps = 48, dots = Array.from({ length: steps + 1 }, (_, i) => point(i / steps)), run = [0];
  for (let i = 1; i <= steps; i++) run.push(run[i - 1]! + vLen(vSub(dots[i]!, dots[i - 1]!)));
  const length = run[steps]!;
  const place = (k: number) => { const s = clamp01(k) * length; let i = 0; while (i + 2 < run.length && run[i + 1]! < s) i++; return [i, (s - run[i]!) / Math.max(1e-6, run[i + 1]! - run[i]!)] as const; };
  return {
    length,
    at: (k) => { const [i, r] = place(k); return lerpV(dots[i]!, dots[i + 1]!, r); },
    along: (k) => { const [i, r] = place(k), d = (j: number) => vNorm(vSub(dots[Math.min(steps, j + 1)]!, dots[Math.max(0, j - 1)]!)); return vNorm(lerpV(d(i), d(i + 1), r)); },
  };
};
/** 一发在自己的坐标里从原点沿 +x 飞，落到场景里由 frameAt 摆 */
type Flight = { spell: Flyer; target: V3; launch: number; rate: number; tracks: Track[]; route: Route; goal: number };
const origin: V3 = [0, 0, 0];
/** 立着的东西不跟着路线低头抬头 */
const upright = new Set(['cyclone', 'ice_storm', 'bouncy_bubble']);
const plan = (spell: Flyer): Flight => {
  const launch = b(31, spell.beat), route = routeOf(mouthAt(spell, launch), spell), goal = route.length / spell.size;
  const target: V3 = [goal + overshoot, 0, spell.id === 'cyclone' || spell.id === 'blossoming' ? 0 : -chest], tracks = tracksOf[spell.id]!(origin, target, spell.seed), lead = tracks[0]!;
  let tick = 0;
  while (tick < 240 && lead.at(tick)[0] < goal) tick += 0.1;
  return { spell, target, launch, rate: (lead.from + tick) / 20 / (settled - launch), tracks, route, goal };
};
let flights: Map<Flyer, Flight> | undefined;
const flightOf = (spell: Flyer) => (flights ??= new Map(wall.filter((s): s is Flyer => s.kind === 'fly').map((s) => [s, plan(s)]))).get(spell)!;
/** 这一刻领头那一颗在场景里的位置、整发的朝向，和它在自己坐标里的位置 */
const frameAt = (f: Flight, clock: number) => {
  const lead = f.tracks[0]!, own = lead.at(Math.max(0, (clock - f.launch) * f.rate * 20 - lead.from)), k = clamp01(own[0] / f.goal), d = f.route.along(k), flat = upright.has(f.spell.id);
  const yaw = Math.atan2(d[1], d[0]), pitch = flat ? 0 : -Math.atan2(d[2], Math.hypot(d[0], d[1]));
  return { own, at: f.route.at(k), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pitch, yaw, 'ZYX')) };
};
/** 刚出手时小、飞开了才长足：不糊成一团把她盖住 */
const swell = (f: Flight, clock: number) => lerp(0.35, 1, smoothstep01(clamp01((f.tracks[0]!.at(Math.max(0, (clock - f.launch) * f.rate * 20 - f.tracks[0]!.from))[0] / f.goal) / 0.45)));
/** 第 j 颗在场景里的位置；还没生出来是 null */
const bodyAt = (f: Flight, j: number, clock: number): V3 | null => {
  const track = f.tracks[j]!, tick = (clock - f.launch) * f.rate * 20 - track.from;
  if (tick < 0) return null;
  const { own, at, turn } = frameAt(f, clock);
  return j === 0 ? at : vAdd(at, new THREE.Vector3(...vSub(track.at(tick), own)).multiplyScalar(f.spell.size * swell(f, clock)).applyQuaternion(turn).toArray() as V3);
};

const monolithHeight = pillar.height;

// ── 放大 ──
const scaled = new WeakMap<THREE.BufferAttribute, number>();
/** 正对镜头的面片大小写在实例属性里，不跟着组放大，这里另乘。每次提交后数据都重写过（版本变了）才乘一次 */
const growSprites = (group: THREE.Object3D, size: number) => group.traverse((o) => {
  const geometry = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
  for (const name of ['iSize', 'iHalf'] as const) {
    const a = geometry?.getAttribute?.(name) as THREE.BufferAttribute | undefined;
    if (!a || scaled.get(a) === a.version) continue;
    const n = Math.min(a.count, (geometry as THREE.InstancedBufferGeometry).instanceCount);
    for (let i = 0; i < n; i++) { a.setX(i, a.getX(i) * size); if (name === 'iSize') a.setY(i, a.getY(i) * size); }
    a.needsUpdate = true;
    scaled.set(a, a.version);
  }
});
/** 放大一发：模型、路线靠组，面片另乘 */
const Grown: React.FC<{ size: number; grain?: number; position: V3; turn?: THREE.Quaternion; children: React.ReactNode }> = ({ size, grain = 1, position, turn, children }) => {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => { ref.current!.userData[beforeProject] = () => growSprites(ref.current!, size * grain); }, [size, grain]);
  return <group ref={ref} position={position} quaternion={turn} scale={size}>{children}</group>;
};
/** 以 at 为中心放大，at 不动 */
const about = (at: V3, size: number) => vScale(at, 1 - size);

const sword = [{ tex: png(diamondSword) }];
/** 法术库里的剑是一张薄片，侧着看就没了：同一个位置再放一把有厚度的 */
const SolidSword: React.FC<{ at: V3 }> = ({ at }) => (
  <group position={[at[0] + 0.11, at[1], at[2] + 0.11]} rotation={[Math.PI / 2, 0, 0]}><group rotation={[0, 0, -Math.PI / 4]} scale={0.625}><ItemSprite layers={sword} emissive={0.85} shadow={false} /></group></group>
);

const FlyerSpell: React.FC<{ spell: Flyer; clock: number }> = ({ spell, clock }) => {
  const f = flightOf(spell), sec = (clock - f.launch) * f.rate;
  if (sec < 0) return null;
  const { own, at, turn } = frameAt(f, clock);
  return (
    <Grown size={spell.size * swell(f, clock)} grain={grains[spell.id]} position={at} turn={turn}>
      <group position={vScale(own, -1)}>
        <SpellPerformance id={spell.id} sec={sec} from={origin} target={f.target} seed={spell.seed} />
        {spell.id === 'sword' && <SolidSword at={own} />}
      </group>
    </Grown>
  );
};
const StanderSpell: React.FC<{ spell: Stander; clock: number }> = ({ spell, clock }) => {
  const { at, size, hang, age, id, seed } = spell, start = b(31, spell.beat), sec = age * ((clock - start) / (settled - start)), target: V3 = [at[0], at[1], at[2] - hang];
  return sec < 0 ? null : <Grown size={size} position={about(at, size)}><SpellPerformance id={id} sec={sec} from={vMad(at, vSub(wandTipAt(start), at), 1 / size)} target={target} seed={seed} options={{ castTick: 20, noWarningRing: true }} /></Grown>;
};
const BeamSpell: React.FC<{ spell: Beam; clock: number; t: number }> = ({ spell, clock, t }) => {
  const { at, size, age, id, seed } = spell, start = b(31, spell.beat), sec = age * ((clock - start) / (settled - start));
  if (sec < 0) return null;
  const root = spell.from ?? (fromWand.has(id) ? wandTipAt(Math.min(clock, stopAt)) : mouthAt(spell, clock)), tip = vMad(root, vSub(at, root), Math.max(0.05, beamReach(spell, t))), from = vMad(tip, vSub(root, tip), 1 / size);
  return <Grown size={size} position={about(tip, size)}><SpellPerformance id={id} sec={sec} from={from} target={[tip[0], tip[1], tip[2] - chest]} seed={seed} /></Grown>;
};
/** 砸过来的黑曜石柱走到哪、翻成什么样 */
const slabAt = (spell: Slab, clock: number) => {
  const start = b(31, spell.beat), k = clamp01((clock - start) / (settled - start)), route = routeOf(spell.from, { at: spell.at, turn: 0.3 });
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...spell.tilt)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...vNorm(spell.axis)), (k - 1) * spell.turns * Math.PI * 2));
  return { k, route, at: route.at(k), turn };
};
const FlyingSlab: React.FC<{ spell: Slab; clock: number }> = ({ spell, clock }) => {
  const { k, at, turn } = slabAt(spell, clock);
  return k <= 0 ? null : <group position={at} quaternion={turn} scale={spell.size}><group position={[0, 0, -monolithHeight / 2]}><Monolith sec={clock} glow={1.3} /></group></group>;
};

/** 拖尾沿途多粗（0 尾、1 头）：头上收一收，不在弹体后面留一截齐头的白杠 */
const taper = (u: number) => (0.06 + 0.94 * u ** 0.85) * (1 - 0.8 * smoothstep01((u - 0.78) / 0.22));
/** 弹体的拖尾和柔光；halo 圆的那圈柔光留几成 */
const trailsOf = (spells: readonly WallSpell[], clock: number, halo: number) => {
  const ribbons: Ribbon[] = [], glows: Glow[] = [];
  for (const spell of spells) {
    if (spell.kind === 'stand') {
      const k = clamp01((clock - b(31, spell.beat)) / 0.4);
      if (spell.aura && k * halo > 0) glows.push(new Glow(spell.at, undefined, 1.9 * spell.size, rgb(spell.aura), 0.75 * k * halo));
    } else if (spell.kind === 'slab') {
      const { k, route, at } = slabAt(spell, clock);
      if (k <= 0) continue;
      if (halo > 0) glows.push(new Glow(at, undefined, 1.7 * spell.size, colors.arcane.edge, 0.5 * halo));
      ribbons.push({ path: Array.from({ length: 11 }, (_, i) => route.at(Math.max(0, k - 0.3 + 0.03 * i))), width: 0.42 * spell.size, look: 'comet', ...colors.arcane, core: colors.arcane.body, alpha: 0.7, seed: spell.seed });
    } else if (spell.kind === 'fly') {
      const f = flightOf(spell), look = styles[spell.id]!;
      f.tracks.forEach((_, j) => {
        const head = bodyAt(f, j, clock);
        if (!head) return;
        const grown = swell(f, clock);
        if (look.halo * halo > 0) glows.push(new Glow(head, undefined, look.halo * spell.size * grown, look.color.body, 0.42 * grown * halo, 0.25 * grown, 0));
        const path: V3[] = [];
        for (let i = 12; i >= 0; i--) { const p = bodyAt(f, j, Math.max(f.launch, clock - (look.sec * i) / 12)); if (p) path.push(p); }
        if (path.length > 2) ribbons.push({ path, width: path.map((_, i) => look.width * spell.size * grown * taper(i / (path.length - 1))), look: look.look, ...look.color, alpha: 0.9, seed: spell.seed + j });
      });
    }
  }
  return { ribbons, glows };
};

const strayHues = [colors.fire, colors.arcane, colors.soul, colors.storm, colors.blood, colors.ice, colors.void, colors.venom] as const;
/** 掠过她身边的流光；飞得低的砸在她身后地上，炸一小团 */
const straysOf = (clock: number) => {
  const ribbons: Ribbon[] = [], glows: Glow[] = [];
  for (const s of strays) {
    const wand = vAdd(apollyonAt(s.launch), [-0.6, 0, 1.4]), gap = vLen(vSub(s.at, wand)), k = ((clock - s.launch) * s.speed) / gap, land = (wand[2] - groundY) / Math.max(0.1, wand[2] - s.at[2]), end = Math.min(1.7, land);
    const look = strayHues[s.tint % strayHues.length]!, head = Math.min(k, end), tail = Math.max(0.06, k - s.length / gap), alpha = smoothstep01((k - 0.06) / 0.2) * (land < 1.7 ? 1 : 1 - smoothstep01((k - 1.25) / 0.45));
    if (k > 0.1 && tail < head - 0.004 && alpha > 0) ribbons.push({ path: [0, 0.25, 0.5, 0.75, 1].map((u) => vMad(wand, vSub(s.at, wand), lerp(tail, head, u))), width: [0.1, 0.4, 0.7, 1, 0.5].map((w) => w * s.width), look: 'comet', ...look, alpha, seed: s.seed });
    const burst = land < 1.7 ? ((k - land) * gap) / s.speed : -1;
    if (burst < 0 || burst > 0.26) continue;
    const at = vMad(wand, vSub(s.at, wand), land), rand = mulberry32(s.seed), left = 1 - burst / 0.26, reach = 1.5 * (1 - (1 - burst / 0.26) ** 3);
    // 光团抬到离地大半个半径：贴着地的话下半边被地面齐齐切掉，露出一道直边
    const wide = 0.5 + 0.6 * reach;
    glows.push(new Glow([at[0], at[1], at[2] + 0.75 * wide], undefined, wide, look.body, 0.75 * left ** 2, 0.8 * left));
    for (let i = 0; i < 9; i++) { const a = rand() * Math.PI * 2, up = 0.25 + 0.9 * rand(), d: V3 = [Math.cos(a), Math.sin(a), up], far = reach * (0.5 + 0.7 * rand()); glows.push(new Glow(vMad(at, d, 0.45 * far), vMad(at, d, far), 0.03, i % 2 ? look.core : look.body, left, 0.6)); }
  }
  return { ribbons, glows };
};

/** side：1 只画停在中线北边的，−1 只画南边的，不给就全画。停住以后画到什么时候由用的人定；alive 给了就只画它点头的那些（世界斩劈开以后一发发灭掉）；halo 弹体外面那圈柔光留几成 */
export const SpellWall: React.FC<{ t: number; side?: 1 | -1; alive?: (s: WallSpell) => boolean; halo?: number }> = ({ t, side, alive, halo = 1 }) => {
  if (t < b(31)) return null;
  // 全场停住以后拖尾、柔光褪掉大半：剩下一件件停在半空的东西，看得清是什么，也不糊住酒狐
  const hush = lerp(1, 0.35, smoothstep01((t - stopAt - 0.03) / 0.3));
  const clock = wallSec(t), spells = wall.filter((s) => (!side || (s.at[1] >= slashSpot[1] ? 1 : -1) === side) && (!alive || alive(s))), { ribbons, glows } = trailsOf(spells, clock, halo * hush), passing = t < shotFrom.thumb ? straysOf(clock) : undefined;
  return (
    <>
      {spells.map((s) => (s.kind === 'fly' ? <FlyerSpell key={s.seed} spell={s} clock={clock} /> : s.kind === 'stand' ? <StanderSpell key={s.seed} spell={s} clock={clock} /> : s.kind === 'slab' ? <FlyingSlab key={s.seed} spell={s} clock={clock} /> : <BeamSpell key={s.seed} spell={s} clock={clock} t={t} />))}
      <StreamRibbons items={(passing ? [...ribbons, ...passing.ribbons] : ribbons).map((r) => (hush < 1 ? { ...r, alpha: r.alpha * hush } : r))} sec={clock} />
      <CastCircles spells={spells} clock={clock} hueOf={hueOf} />
      <GlowQuads items={passing ? [...glows, ...passing.glows] : glows} nearFade={[1.2, 3]} />
    </>
  );
};
