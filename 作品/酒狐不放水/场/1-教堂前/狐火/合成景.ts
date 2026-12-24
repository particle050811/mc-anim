// 狐火跑单前半：跳出终端 → 整棵合成树长满 → 一拍叼一样料、一样长一条尾巴 → 九尾张开、卷成无尽催化剂。纯画法，时间是歌里的秒。
import { clamp01, easeInQuad, easeOutCubic, lerp, mod, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { flowAtlas } from '../合成/贴图.ts';
import { cosmos, gallop, mixPose, mouthOf, poses, poseTrack, stride, tipOf, type FoxLook, type Pose, type Tail } from './狐.ts';
import { beat, biteAt, compass, cue, deep, dither, dusk, lagging, lamp, loot, moon, night, petals, show, span, splash, spring, tau, violet } from './共用.ts';
import { disc, H, icon, label, rgb, ring, sheetOf, stars, textWidth, W, type C2, type P } from './像素.ts';

/** 平常那条尾巴 */
const ownTail: Tail = { angle: Math.PI - 0.1, long: 60, wide: 11, tip: '#fff0cf', curl: 0.35, wave: 0.12 };

// ── 终端屏幕：三维里那台、像素世界里这台画的是同一张（104 见方） ──
export const uiSize = 104;
export const paintUi = (g: C2, t: number) => {
  const a = flowAtlas(), pressed = t >= cue.press ? 1 : 0, breathe = 0.5 + 0.5 * Math.sin(((t - cue.press) / beat) * tau);
  g.fillStyle = '#17104a'; g.fillRect(0, 0, uiSize, uiSize);
  for (let y = 0; y < uiSize; y += 2) { g.fillStyle = 'rgba(120,130,255,0.13)'; g.fillRect(0, y, uiSize, 1); }
  disc(g, 52, 36, 30, '#22186a'); disc(g, 52, 36, 24, '#2f2388');
  icon(g, a, 'infinity_catalyst', 52, 36, 48, 1 + (t * 6) % 3); label(g, a, '44', 74, 48, '#ffffff', 2, true);
  const by = 76 + pressed * 2; g.fillStyle = '#0c0830'; g.fillRect(7, 76, 90, 23); g.fillStyle = pressed ? '#ffd27a' : '#ff9a3c'; g.fillRect(8, by, 88, 19); if (!pressed) { g.fillStyle = '#b8561f'; g.fillRect(8, 95, 88, 3); g.fillStyle = `rgba(255,240,200,${0.25 * breathe})`; g.fillRect(8, by, 88, 19); }
  label(g, a, '开始', 35, by + 2, '#4a1c30', 2);
};
const device = (g: C2, lit: C2, t: number, cx: number, cy: number, zoom: number) => {
  const a = flowAtlas(), cell = 13 * zoom, ui = sheetOf(uiSize, uiSize), size = 16 * cell, shell = sheetOf();
  paintUi(ui, t);
  icon(shell, a, 'handheld', cx, cy, size); shell.globalCompositeOperation = 'source-atop'; shell.fillStyle = `rgba(52,30,120,${0.42 * span(t, cue.press, cue.press + 0.25)})`; shell.fillRect(0, 0, W, H); shell.fillStyle = `rgba(206,206,255,${0.72 * (1 - span(t, cue.press, cue.press + 0.2))})`; shell.fillRect(0, 0, W, H); g.drawImage(shell.canvas, 0, 0);
  // 屏幕在图上是第 4～11 列、第 5～12 行，正中比整张图低一格
  g.drawImage(ui.canvas, Math.round(cx - 4 * cell), Math.round(cy - 3 * cell), 8 * cell, 8 * cell);
  lamp(lit, cx, cy + cell, 110 * zoom, '#7c6bff', 0.4 * span(t, cue.press, cue.press + 0.25));
};
const embers = (g: C2, lit: C2, from: P, to: P, n: number, seed: number, age: number) => { const r = mulberry32(seed); for (let i = 0; i < n; i++) { const q = r(), life = 1 - age * (0.7 + r()); const x = lerp(from[0], to[0], q) + (r() - 0.5) * 26 * (1 + age), y = lerp(from[1], to[1], q) - 24 * Math.sin(Math.PI * q) + (r() - 0.5) * 26 + age * 22; if (life <= 0) continue; const w = Math.max(1, Math.round((1 + 3 * r()) * life)); g.fillStyle = ['#ffd27a', '#f5872b', '#c14a23', '#ff5a6e'][i % 4]!; g.fillRect(Math.round(x), Math.round(y), w, w); lit.fillStyle = 'rgba(255,140,50,0.5)'; lit.fillRect(Math.round(x), Math.round(y), w, w); } };

// ── 一：从按钮里窜出来，落到合成树跟前 ──
const perch: P = [98, 206], perchSize = 1.02;
/** 狐狸的路：按钮 → 跳过屏幕边 → 落在枝上。镜头跟着它走，这里直接写在画面里的位置 */
const outAt = (t: number): P => { const k = span(t, cue.leap, cue.star + 0.14), e = k; return [lerp(214, perch[0], smoothstep01(e)) + 150 * Math.sin(Math.PI * k ** 0.8), lerp(206, perch[1] - 29 * perchSize, k) - 118 * Math.sin(Math.PI * k ** 0.85)]; };
const leaving = (g: C2, lit: C2, t: number) => {
  const k = span(t, cue.press + 0.05, cue.star), pull = easeOutCubic(k), zoom = lerp(270 / 104, 0.8, pull), slide = smoothstep01(span(t, cue.leap + 0.1, cue.star));
  g.drawImage(night(), 0, 0); stars(g, 150, 21, -120 * k, -40 * k, t); petals(g, 46, 5, t, -1 - 3 * k);
  const u = 13 * zoom; device(g, lit, t, 240 - 330 * slide, 135 - u + 40 * slide, zoom);
};

// ── 二：整棵合成树，八道光的星（布局照 ATM10「The Star」那章：正中特大，八样主料贴着围一圈，细料一格格排满） ──
const pitch = 18, seat = 45;
type Node = { x: number; y: number; far: number; ray: number; name: string };
const nodes: readonly Node[] = (() => {
  const out: Node[] = [], used = compass.map(() => 0);
  const arms: [number, number][] = [];
  for (let far = 4; far <= 7; far++) for (let m = -(7 - far) + (far === 4 ? 1 : 0) - 0; m <= 7 - far - (far === 4 ? 1 : 0); m++) arms.push([far, m]);
  const dirs = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const;
  dirs.forEach(([dx, dy], ray) => {
    const cells: [number, number][] = dx && dy ? ([[4, 4], [5, 4], [4, 5], [5, 5], [3, 4], [4, 3], [6, 6]] as [number, number][]).map(([x, y]) => [x * dx, y * dy]) : arms.map(([far, m]) => (dx ? [far * dx, m] : [m, far * dy]));
    cells.forEach(([x, y]) => { const stuff = compass[ray]!.stuff; out.push({ x: x * pitch, y: y * pitch, far: Math.max(Math.abs(x), Math.abs(y)), ray, name: stuff[used[ray]!++ % stuff.length]! }); });
  });
  return out;
})();
const rayDir = (i: number): P => [Math.sin((i / 8) * tau), -Math.cos((i / 8) * tau)];
const mainSeat = (i: number): P => { const [x, y] = rayDir(i); return [Math.sign(Math.round(x * 2)) * seat, Math.sign(Math.round(y * 2)) * seat]; };
/** 每一格几时冒出来：正中 → 八样主料 → 一圈圈往外 */
const mainPop = (i: number) => cue.star + 0.22 * beat + i * 0.012, nodePop = (n: Node) => cue.star + (0.42 + 0.16 * (n.far - 4)) * beat + n.ray * 0.008;
const starSheet = (t: number, lit: C2, cx: number, cy: number, zoom: number): HTMLCanvasElement => {
  const g = sheetOf(), a = flowAtlas(), done = t > cue.full, flow = (t - cue.full) / beat;
  const tile = (x: number, y: number, size: number, color: string, k: number) => { const s = Math.round(size * k); g.fillStyle = '#0d0a30'; g.fillRect(Math.round(cx + x - s / 2), Math.round(cy + y - s / 2), s, s); g.globalAlpha = 0.34; g.fillStyle = color; g.fillRect(Math.round(cx + x - s / 2) + 1, Math.round(cy + y - s / 2) + 1, s - 2, s - 2); g.globalAlpha = 1; };
  g.save(); g.translate(cx, cy); g.scale(zoom, zoom); g.translate(-cx, -cy);
  // 光顺着八道角往正中流：谁合成谁
  compass.forEach((c, i) => { const [dx, dy] = rayDir(i), diag = i % 2 === 1, long = diag ? 150 : 128, k = span(t, cue.star + 0.6 * beat, cue.full); g.fillStyle = c.color; for (let d = 20; d < long * k; d += 2) { const pulse = Math.max(0, Math.cos(((d / 34) + flow * 1.6) * tau)) ** 4; g.globalAlpha = 0.35 + 0.65 * pulse; g.fillRect(Math.round(cx + dx * d) - 1, Math.round(cy + dy * d) - 1, 3, 3); } g.globalAlpha = 1; });
  for (const n of nodes) { const k = spring((t - nodePop(n)) / 0.16, 2.2); if (t < nodePop(n)) continue; const c = compass[n.ray]!, pulse = done ? Math.max(0, Math.cos(((n.far * pitch) / 100 + flow * 1.25) * tau)) ** 5 : 0; tile(n.x, n.y, 17, c.color, k); icon(g, a, n.name, cx + n.x, cy + n.y, Math.round(16 * k), t * 8); if (pulse > 0.2) { g.globalAlpha = 0.45 * pulse; g.fillStyle = c.color; g.fillRect(cx + n.x - 8, cy + n.y - 8, 17, 17); g.globalAlpha = 1; } }
  compass.forEach((c, i) => { if (t < mainPop(i)) return; const k = spring((t - mainPop(i)) / 0.2, 2.4), [x, y] = mainSeat(i); lamp(lit, cx + x * zoom, cy + y * zoom, 34 * zoom, c.color, 0.5); tile(x, y, 38, c.color, k); g.strokeStyle = c.color; g.lineWidth = 2; const s = Math.round(36 * k); g.strokeRect(Math.round(cx + x - s / 2), Math.round(cy + y - s / 2), s, s); icon(g, a, c.icon, cx + x, cy + y, Math.round(32 * k), t * c.fps); });
  if (t >= cue.star) { const k = spring((t - cue.star) / 0.2, 2.4), s = Math.round(50 * k); g.fillStyle = '#ffffff'; g.fillRect(cx - s / 2 - 2, cy - s / 2 - 2, s + 4, s + 4); g.fillStyle = '#120c34'; g.fillRect(cx - s / 2, cy - s / 2, s, s); icon(g, a, 'infinity_catalyst', cx, cy, Math.round(48 * k), 1 + (t * 6) % 3); label(g, a, '44', cx + 26 - textWidth(a, '44') * 2 * k, cy + 10, '#ffffff', 2, true); lamp(lit, cx, cy, 60 * zoom, '#d8c8ff', 0.45); }
  g.restore();
  return g.canvas;
};
const bough = (g: C2, pts: readonly P[], from: number, to: number, body: string, rim: string) => { const n = 170; for (let i = 0; i <= n; i++) { const u = (i / n) * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(u)), f = smoothstep01(u - k), x = lerp(pts[k]![0], pts[k + 1]![0], u - k), y = lerp(pts[k]![1], pts[k + 1]![1], f), w = lerp(from, to, i / n); g.fillStyle = body; g.fillRect(Math.round(x) - 2, Math.round(y - w / 2), 5, Math.max(1, Math.round(w))); g.fillStyle = rim; g.fillRect(Math.round(x) - 2, Math.round(y - w / 2), 5, 1); } };
const starAt: P = [316, 135];
/** 在枝上：落地一沉、站稳、抬头看树、蹲、跳进去 */
const perchAct = (t: number): { at: P; pose: Pose; turn: number } => {
  const land = cue.star + 0.14, off = cue.dive, base: P = [perch[0], perch[1] - 29 * perchSize];
  const look: Pose = { ...poses.stand, head: [0, -3, -0.28], ear: -0.12 + 0.3 * Math.max(0, Math.sin((t - cue.full) * 21)) * (t > cue.full && t < cue.full + 0.3 ? 1 : 0), jaw: 0 };
  const pose = poseTrack([[cue.leap, poses.launch], [cue.leap + 0.16, poses.fly], [cue.star - 0.04, poses.tuck], [land, poses.land], [land + 0.09, poses.crouch], [land + 0.26, look], [off - 0.3, look], [off - 0.08, poses.crouch], [off + 0.05, poses.launch], [off + 0.2, poses.fly]], t);
  if (t < land) return { at: outAt(t), pose, turn: lerp(-0.42, 0.42, span(t, cue.leap, land)) };
  const k = span(t, off, cue.hunt + 0.02);
  return { at: [lerp(base[0], 206, smoothstep01(k)), lerp(base[1], 150, k) - 40 * Math.sin(Math.PI * k)], pose, turn: -0.4 * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - k) };
};
const tree = (g: C2, lit: C2, t: number) => {
  const k = span(t, cue.dive + 0.02, cue.hunt + 0.1), rushIn = easeInQuad(k), zoom = 1 + 2.4 * rushIn;
  g.drawImage(night(), 0, 0); stars(g, 150, 21, -120 - 60 * rushIn, -40, t);
  const [cx, cy] = [lerp(starAt[0], 250, k), starAt[1]];
  moon(g, cx, cy, (118 + 5 * Math.sin((t / beat) * tau)) * spring(span(t, cue.star - 0.12, cue.star + 0.25), 0.8) * (1 + rushIn), dusk.slice(0, 3)); lamp(lit, cx, cy, 170, '#7a66ff', 0.3);
  g.drawImage(starSheet(t, lit, cx, cy, zoom), 0, 0);
  bough(g, [[-10, perch[1] + 16 + 160 * rushIn], [84, perch[1] + 9 + 160 * rushIn], [168, perch[1] + 24 + 160 * rushIn]], 26, 3, '#1a1040', '#7a4bb8');
  petals(g, 40, 5, t, -1.5);
};

// ── 三：飞奔，一拍叼一样料、长一条尾巴；账上的数一路往下掉 ──
export const savings = 3_862_917_453;
const price: Record<string, number> = { N: 1_024, NW: 5_376, W: 20_000, NE: 26_009, SW: 41_472, E: 337_944, SE: 458_752, S: 575_530_000 };
const digits = (n: number) => String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, ',');
/** 价钱照 ProjectE，一样各取 44 份；取走一样，数字用半拍滚过去 */
export const balance = (t: number) => Math.round(loot.reduce((left, m, i) => left - 44 * price[m.id]! * smoothstep01(span(t, biteAt(i) - 0.02, biteAt(i) + 0.2)), savings));
const account = (g: C2, t: number) => {
  const a = flowAtlas(), left = balance(t), drop = 50 * (1 - smoothstep01(span(t, cue.hunt + 0.1, cue.hunt + 0.4))) + 60 * easeInQuad(span(t, cue.unfurl + 0.62, cue.unfurl + 0.85)), y = Math.round(232 + 8 * span(t, cue.unfurl, cue.unfurl + 0.14) + drop), w = 226, x = Math.round(lerp(242, 127, easeOutCubic(span(t, cue.unfurl, cue.unfurl + 0.14))));
  if (y > H) return;
  g.fillStyle = '#c6c6c6'; g.fillRect(x, y, w, 28); g.fillStyle = '#ffffff'; g.fillRect(x, y, w, 2); g.fillRect(x, y, 2, 28); g.fillStyle = '#555555'; g.fillRect(x, y + 26, w, 2); g.fillRect(x + w - 2, y, 2, 28);
  label(g, a, 'EMC：', x + 8, y + 6, '#404040', 2); label(g, a, `${left < 0 ? '-' : ''}${digits(left)}`, x + 62, y + 6, '#404040', 2);
};
const fruit = ['apple', 'golden_apple', 'carrot', 'diamond', 'emerald', 'neutron_nugget', 'ender_pearl', 'nether_star', 'diamond_lattice', 'gold_ingot', 'iron_ingot', 'redstone', 'lapis_lazuli', 'amethyst_shard', 'copper_ingot', 'music_disc_mellohi', 'honey_bottle', 'chorus_fruit', 'pufferfish', 'egg', 'wheat', 'neutron_pile', 'netherite_scrap', 'sweet_berries'];
const foxSize = 1.5;
/**
 * 八口的镜头，一口一个：头两口平着跑，让人看懂；第三口起枝子往天上翘，越跑越高；第五口贴到脸前；第六口拉远，陡坡上一个小影子；
 * 第七口跳离枝梢去咬永恒奇点；第八口就是九尾张开那一下。
 */
type Shot = { x: number; ground: number; size: number; /** 枝子往上翘几弧度 */ rise: number; /** 这一口跳多高（粒） */ hop: number; moon: readonly [x: number, y: number, r: number]; /** 枝子多厚，往后越来越细，底下露出天 */ bough: number };
const shots: readonly Shot[] = [
  { x: 196, ground: 212, size: 1.5, rise: 0, hop: 8, moon: [372, 88, 74], bough: 90 },
  { x: 196, ground: 212, size: 1.5, rise: 0, hop: 14, moon: [372, 88, 74], bough: 90 },
  { x: 176, ground: 216, size: 1.32, rise: 0.1, hop: 34, moon: [356, 92, 82], bough: 60 },
  { x: 180, ground: 206, size: 1.32, rise: 0.2, hop: 18, moon: [340, 84, 86], bough: 34 },
  { x: 206, ground: 250, size: 2, rise: 0.12, hop: 20, moon: [330, 100, 104], bough: 40 },
  { x: 176, ground: 190, size: 1.02, rise: 0.4, hop: 30, moon: [262, 118, 112], bough: 26 },
  { x: 184, ground: 214, size: 1.24, rise: 0.3, hop: 62, moon: [262, 112, 108], bough: 20 },
];
/** 两口之间镜头换过去，咬住那一刻是停稳的 */
const shotAt = (t: number): Shot => {
  const u = (t - biteAt(0)) / beat, i = Math.max(0, Math.min(shots.length - 1, Math.floor(u))), k = smoothstep01(span(u - i, 0.26, 0.74)), a = shots[i]!, z = shots[Math.min(shots.length - 1, i + 1)]!, mix = (f: (s: Shot) => number) => lerp(f(a), f(z), k);
  return { x: mix((s) => s.x), ground: mix((s) => s.ground), size: mix((s) => s.size), rise: mix((s) => s.rise), hop: 0, moon: [mix((s) => s.moon[0]), mix((s) => s.moon[1]), mix((s) => s.moon[2])], bough: mix((s) => s.bough) };
};
/** 爬到多高（0 平地，1 枝梢）：天色、星星、远处的枝都跟它走 */
const heightAt = (t: number) => smoothstep01(span(t, biteAt(1) + 0.4 * beat, biteAt(6)));
/** 离开枝梢、扑进月亮 */
const leapAt = (t: number) => easeInQuad(span(t, biteAt(6) + 0.62 * beat, cue.unfurl));
const cycleAt = (t: number) => (t - cue.hunt) / beat + (cue.hunt - biteAt(0)) / beat + 0.5;
/** 狐狸这一刻站多高、身子朝哪、什么姿势 */
const runAt = (t: number): { x: number; y: number; size: number; turn: number; pose: Pose } => {
  const shot = shotAt(t), c = cycleAt(t), n = Math.floor(c), f = c - n, p = gallop(c), h = shots[n]?.hop ?? 0, air = span(f, 0.24, 0.76), hop = h * Math.sin(Math.PI * air), up = -(h / 120) * Math.cos(Math.PI * air) * (air > 0 && air < 1 ? 1 : 0), big = clamp01(h / 40) * Math.sin(Math.PI * air);
  const last = leapAt(t), lift = 29 * shot.size + p.lift * shot.size + hop, x = shot.x - Math.sin(shot.rise) * lift, y = shot.ground - Math.cos(shot.rise) * lift;
  const jaw = Math.max(0, Math.sin(Math.PI * span(f, 0.3, 0.52))) * 0.55;
  const body = mixPose({ ...p, jaw }, { ...poses.fly, jaw }, Math.max(0.85 * big, smoothstep01(span(last, 0, 0.3))));
  return { x: lerp(x, 218, last), y: lerp(y, 140, last), size: lerp(shot.size, 1.5, last), turn: lerp(up * 1.1 - shot.rise, -0.62, Math.min(1, last * 1.6)), pose: body };
};
export const settledTails = (t: number): Tail[] => loot.flatMap((m, i): Tail[] => {
  const from = biteAt(i) + 0.13 * beat, k = (t - from) / 0.2;
  if (k <= 0 || i > 6) return [];
  const sideOf = i % 2 ? 1 : -1, n = Math.ceil((i + 1) / 2), open = spring(k, 3.2);
  return [{ angle: Math.PI + (sideOf * n * -0.25 + 0.06) * Math.min(1.12, open), long: (78 - n * 2) * open, wide: 10.5 * Math.min(1.25, open), tip: m.color, curl: sideOf * -0.4 + 0.5 * (1 - Math.min(1, k)) * sideOf, wave: 0.1, hot: k < 1.25 }];
});
const hunter = (t: number): FoxLook => { const r = runAt(t), turnAt = (x: number) => runAt(x).turn + 0.32 * Math.sin(tau * cycleAt(x) - 0.5); return { view: 'side', x: r.x, y: r.y, size: r.size, turn: r.turn, pose: r.pose, phase: t * 7, whip: lagging(turnAt, t, 0.17), tails: [ownTail, ...settledTails(t)].reverse() }; };
/** 跑过多少路（粒）：一拍迈一步，步子跟着狐狸大小走，脚才不打滑 */
const ranAt = (t: number) => { const n = Math.max(1, Math.round((t - cue.hunt) * 240)), step = (t - cue.hunt) / n; let sum = 0; for (let i = 0; i < n; i++) sum += shotAt(cue.hunt + (i + 0.5) * step).size * step; return (sum / beat) * stride; };
const mixHex = (a: string, z: string, k: number) => { const p = rgb(a), q = rgb(z); return `#${[0, 1, 2].map((i) => Math.round(lerp(p[i]!, q[i]!, k)).toString(16).padStart(2, '0')).join('')}`; };
/** 贴着镜头扫过去的一丛花，越往后越密；都从两口之间过，不挡咬住那一刻 */
const nearBloom = (g: C2, t: number) => {
  for (const [i, low] of [[1, 1], [2, 0], [3, 1], [4, 0], [4.9, 1], [5.5, 0]] as const) {
    const q = (t - biteAt(0)) / beat - i - 0.5; if (Math.abs(q) > 0.42) continue;
    const x = 240 - q * 1150, y = low ? 268 : 2, up = low ? -1 : 1, r = mulberry32(60 + i * 10), puffs = Array.from({ length: 13 }, () => [x + (r() - 0.5) * 190, y + up * r() * 16, 12 + 15 * r()] as const);
    // 一团团樱花：暗的垫底，亮的朝月亮那边叠上去
    for (const [color, lift, k] of [['#1b0f3c', 0, 1], ['#5a2468', 4, 0.74], ['#a8427f', 7, 0.46]] as const) for (const [px, py, size] of puffs) disc(g, px + lift * 0.6, py + (low ? -lift : lift * 0.3), size * k, color);
    for (const [px, py, size] of puffs) for (let j = 0; j < 4; j++) { g.fillStyle = '#ff9dbb'; g.fillRect(Math.round(px + (r() - 0.3) * size), Math.round(py + (low ? -1 : 0.6) * r() * size * 0.8), 2, 2); }
  }
};
const hunt = (g: C2, lit: C2, t: number) => {
  const a = flowAtlas(), shot = shotAt(t), run = ranAt(t), last = leapAt(t), sink = 190 * last, high = heightAt(t), fast = span(t, biteAt(2), biteAt(6)), slant = Math.tan(shot.rise);
  /** 枝面在横 x 处多高 */
  const top = (x: number) => shot.ground + sink - (x - shot.x) * slant;
  g.drawImage(night(), 0, 0); g.globalAlpha = high; g.drawImage(deep(), 0, 0); g.globalAlpha = 1; stars(g, 150 + Math.round(60 * high), 21, -180 - run * 0.03, -40 + 90 * high, t);
  // 高处才看得见的一道天河，斜着往上
  if (high > 0) { const r = mulberry32(83); g.globalAlpha = high; for (let i = 0; i < 700; i++) { const q = mod(r() - run * 0.00016 * (0.5 + r()), 1), off = (r() + r() + r() - 1.5) * 46; g.fillStyle = Math.abs(off) < 9 ? '#cfd4ff' : Math.abs(off) < 22 ? '#7f6cf0' : '#5246bd'; g.fillRect(Math.round(lerp(-20, 500, q) + off * 0.3), Math.round(lerp(190, -30, q) + off), 1, 1); } g.globalAlpha = 1; }
  const mx = lerp(shot.moon[0], 240, smoothstep01(last)), my = lerp(shot.moon[1], 128, last), mr = lerp(shot.moon[2], 116, last), warm = Math.max(high * 0.6, last);
  moon(g, mx, my, mr, dusk.map((c, i) => mixHex(violet[Math.min(3, i)]!, c, warm))); lamp(lit, mx, my, mr * 1.7, '#8f7bff', 0.35);
  // 远处、近处两层枝，挂满细料，跑起来错开；爬高了就沉到底下去
  const r = mulberry32(7), fall = 210 * high + sink * 0.6;
  for (let i = 0; i < 26; i++) { const x = mod(i * 41 - run * 0.12, W + 80) - 40, y = 14 + r() * 80 + fall * 0.8; if (y < H + 10) icon(g, a, fruit[i % fruit.length]!, x, y, 16, 0, 0.36); }
  bough(g, [[-10, 62 + fall], [120, 32 + fall], [300, 20 + fall], [500, 46 + fall]], 11, 7, '#120e3a', '#3b3192');
  for (let i = 0; i < 9; i++) { const x = mod(i * 62 - run * 0.3, W + 60) - 30, drop = 14 + (i % 3) * 13, y = 40 + (i % 3) * 13 + fall; if (y - drop > H) continue; g.fillStyle = '#0d0a2c'; g.fillRect(Math.round(x), Math.round(y - drop), 1, drop); lamp(lit, x, y + 2, 24, '#ffb45e', 0.42); icon(g, a, fruit[(i * 5 + 2) % fruit.length]!, x + 2 * Math.sin(t * 3 + i), y + 8, 16); }
  // 越跑越快：背后拉出一道道风
  const wind = mulberry32(27); if (fast > 0) for (let i = 0; i < 30; i++) { const v = 0.9 + 1.3 * wind(), x = mod(wind() * 700 - run * v, 700) - 110, y = wind() * 230 - 10, long = Math.round((18 + 60 * wind()) * fast); g.globalAlpha = 0.5 * fast; g.fillStyle = i % 4 ? '#9f8cf5' : '#ffd0e0'; for (let j = 0; j < long; j += 2) g.fillRect(Math.round(x + j), Math.round(y - j * slant), 2, 1); g.globalAlpha = 1; }
  // 脚下的枝：照着翘的角度一列一列画
  for (let x = 0; x < W; x += 2) { const y = Math.round(top(x)), thick = Math.round(shot.bough * (1 - 0.5 * (x / W) * high)); g.fillStyle = '#1a1040'; g.fillRect(x, y, 2, high > 0 || last > 0 ? thick : H); g.fillStyle = '#7a4bb8'; g.fillRect(x, y, 2, 1); if (high > 0.2) { g.fillStyle = '#0e0828'; g.fillRect(x, y + thick - 2, 2, 2); } }
  for (let i = 0; i < 18; i++) { const x = mod(i * 97 - run, 582 + W) - 60, down = 8 + ((i * 13) % 40); if (down > shot.bough * 0.5 - 4) continue; g.fillStyle = '#2a1a5c'; for (let j = 0; j < 26 + ((i * 7) % 30); j += 2) g.fillRect(Math.round(x + j), Math.round(top(x + j)) + down, 2, 2); }
  for (let i = 0; i < 46; i++) { const x = mod(i * 29 - run, 46 * 29) - 10; g.fillStyle = i % 3 ? '#ff9dbb' : '#d9628f'; g.fillRect(Math.round(x), Math.round(top(x)) + 1 + ((i * 7) % Math.max(3, Math.min(12, shot.bough * 0.4))), 3, 2); }
  const fox = hunter(t);
  // 迎面来的料：一拍到嘴边一样，顺着枝子的坡下来
  loot.forEach((m, i) => {
    const at = biteAt(i), far = (at - t) / beat;
    if (far <= 0 || far > 1.6) return;
    const [mouthX, mouthY] = mouthOf(hunter(at)), close = i === 4, x = mouthX + far * (i === 7 ? 90 : 190), y = mouthY - (i === 7 ? 40 : 190 * Math.tan(shots[i]?.rise ?? 0)) * far + 3 * Math.sin(t * 5 + i) * Math.min(1, far * 2), rim2 = close ? 32 : 22;
    lamp(lit, x, y, rim2 * 2, m.color, 0.6); disc(g, x, y, rim2 - 1, '#1b1450'); ring(g, x, y, rim2, 2, m.color); icon(g, a, m.icon, x, y, close ? 48 : 32, t * m.fps);
  });
  show(g, lit, fox, 0.38);
  const count = settledTails(t).length;
  loot.slice(0, 7).forEach((m, i) => {
    const age = (t - biteAt(i)) / beat;
    if (age < 0) return;
    const mouth = mouthOf(fox), ready = i < count, tip = ready ? tipOf(fox, count - 1 - i) : mouth;
    // 叼住亮一圈 → 顺着背飞到尾巴尖 → 就挂在那儿
    if (age < 0.26) ring(g, mouth[0], mouth[1], 12 + 34 * easeOutCubic(age / 0.26), age < 0.13 ? 4 : 2, m.color);
    if (age < 0.5) lamp(lit, mouth[0], mouth[1], 60, m.color, 0.9 * (1 - age * 2));
    const down = age - 0.24, dust = fox.x + 34 - down * stride * shot.size * 0.8; splash(g, dust, top(dust) + 1, down / 0.4, 300 + i, 0.7 + shots[i]!.hop / 60);
    const k = smoothstep01(span(age, 0.12, 0.5)), x = lerp(mouth[0], tip[0], k), y = lerp(mouth[1], tip[1], k) - 46 * Math.sin(Math.PI * k), size = Math.round(lerp(i === 4 ? 48 : 32, 16, k) / 8) * 8;
    if (age >= 0.5) { const q = 6 * Math.exp(-(age - 0.5) * 9); lamp(lit, tip[0], tip[1], 16 + 4 * q, m.color, 0.35 + 0.08 * q); }
    icon(g, a, m.icon, x, y, size, t * m.fps);
  });
  nearBloom(g, t);
  petals(g, 34 + Math.round(26 * fast), 5, t, -5);
  account(g, t);
};

// ── 四：九尾张开；整棵树的料顺着八道光卷进来，合成一颗无尽催化剂 ──
const nineLook = (t: number): FoxLook & { k: number } => {
  const u = (t - cue.unfurl) / beat, k = smoothstep01(span(t, cue.curl, cue.catalyst)), cy = lerp(163, 135, k), spin = 5.2 * k * k;
  const breathe = Math.sin(u * tau * 0.5);
  const tails = compass.map((m, i): Tail => {
    const s = i < 4 ? 1 : -1, near = i < 4 ? i + 0.5 : i - 7.5, fan = -Math.PI / 2 + near * 0.47, full = -Math.PI / 2 + (i / 8) * tau, open = spring((t - cue.unfurl - Math.abs(near) * 0.022) / 0.26, 2.1);
    return { angle: lerp(lerp(-Math.PI / 2, fan, Math.min(1.1, open)), full, k) + spin + 0.05 * (1 - k) * Math.min(1, open) * Math.sin(t * 6.2 - Math.abs(near) * 0.9) * s, long: lerp(98 + 26 * Math.min(1, Math.abs(near) / 2.5) + 2 * breathe, 74, k) * Math.max(0.05, open), wide: lerp(15, 13, k) * Math.min(1.1, Math.max(0.1, open)), tip: m.color, curl: lerp(s * 0.5 + 0.9 * s * (1 - Math.min(1, open)), 1.9, k), wave: 0.1 * (1 - k), hot: t < cue.unfurl + 0.09 };
  });
  const last: Tail = { angle: 0.25, long: 62, wide: 11, tip: '#fff0cf', curl: 2.6 + 0.12 * breathe, wave: 0.1 };
  return { view: 'front', x: 240, y: cy, size: lerp(1.42, 1.35, k) * (u < 0.5 ? lerp(1.12, 1, easeOutCubic(span(u, 0, 0.5))) : 1), phase: t * 3, sink: k, tails: k > 0.5 ? tails : [...tails, last], k };
};
const nine = (g: C2, lit: C2, t: number) => {
  const a = flowAtlas(), fox = nineLook(t), { k } = fox, cx = 240, cy = fox.y, born = t - cue.catalyst, pan = easeInQuad(span(t, cue.fall, cue.forge)) * 230;
  g.drawImage(deep(), 0, 0); stars(g, 190, 31, 0, -pan, t);
  g.save(); g.translate(0, -Math.round(pan)); lit.save(); lit.translate(0, -Math.round(pan));
  moon(g, cx, 128, lerp(116, 100, k), dusk); lamp(lit, cx, 128, 190, '#8a72ff', 0.4);
  petals(g, 60, 9, t, 0.4);
  // 树上那些细料回来了：还是那颗八角星，跟着尾巴一起转、一起往里卷
  if (t > cue.curl - 0.05 && born < 0) {
    const come = easeOutCubic(span(t, cue.curl - 0.05, cue.curl + 0.2)), pull = easeInQuad(span(t, cue.curl + 0.16, cue.catalyst)), turn = 5.2 * k * k, c = Math.cos(turn), s = Math.sin(turn);
    for (const n of nodes) { const d = lerp(1.9, 1.12, come) * (1 - pull), x = cx + (n.x * c - n.y * s) * d, y = cy + (n.x * s + n.y * c) * d; g.globalAlpha = come; icon(g, a, n.name, x, y, pull > 0.6 ? 8 : 16, t * 8); g.globalAlpha = 1; }
  }
  // 刚张开那几帧料还在背后，不挡脸
  const early = t < cue.unfurl + 0.09;
  if (born < 0 && !early) show(g, lit, fox, 0.38);
  if (born < 0) compass.forEach((m, i) => { const [x, y] = tipOf(fox, i), pull = easeInQuad(span(t, cue.curl + 0.2, cue.catalyst)), px = lerp(x, cx, pull), py = lerp(y, cy, pull); lamp(lit, px, py, 30, m.color, 0.55); disc(g, px, py, 18 * (1 - 0.6 * pull), '#1b1450'); ring(g, px, py, 19 * (1 - 0.6 * pull), 2, m.color); icon(g, a, m.icon, px, py, pull > 0.5 ? 16 : 32, t * m.fps); });
  if (early) show(g, lit, fox, 0.38);
  if (t < cue.unfurl + 0.3) { const q = span(t, cue.unfurl, cue.unfurl + 0.3); compass.forEach((m, i) => ring(g, cx, cy - 10, 30 + 230 * easeOutCubic(q) - i * 4, 3, m.color)); }
  if (k > 0.55) {
    const pop = born < 0 ? smoothstep01((k - 0.55) / 0.45) : spring(born / 0.22, 2.6) * 0.17 + 0.83, burst = span(t, cue.fall, cue.fall + 0.12), size = 16 * Math.max(1, Math.round(lerp(1, 6, pop)));
    if (burst < 1) {
      disc(lit, cx, cy, size * 0.52, '#000000'); lamp(lit, cx, cy, 90, '#cdbcff', 0.5 * k * (1 - burst)); disc(g, cx, cy, size * 0.54, '#120c34'); if (born > 0) compass.forEach((m, i) => { const [dx, dy] = rayDir(i); g.fillStyle = m.color; for (let d = 54; d < 54 + 60 * easeOutCubic(span(born, 0, 0.25)); d += 6) { g.globalAlpha = 1 - span(born, 0.1, 0.5); g.fillRect(Math.round(cx + dx * d) - 2, Math.round(cy + dy * d) - 2, 5, 5); } g.globalAlpha = 1; });
      icon(g, a, 'infinity_catalyst', cx, cy, size, 1 + (t * 6) % 3);
      if (born > 0.06) label(g, a, String(Math.min(44, Math.max(1, Math.round(44 * span(born, 0.06, 0.3))))), cx + 34, cy + 30, '#ffffff', 3, true);
    }
  }
  g.restore(); lit.restore();
  // 四十四颗一起往下掉，夜空色的狐狸从正中跳出来，追着它们扎下去
  if (t > cue.fall) {
    const r = mulberry32(44), age = t - cue.fall;
    for (let i = 0; i < 44; i++) { const d = r() * tau, v = 60 + 200 * r(), x = cx + Math.cos(d) * v * (1 - Math.exp(-age * 7)), y = cy + Math.sin(d) * v * 0.7 * (1 - Math.exp(-age * 7)) + 700 * age * age * (0.6 + 0.5 * r()) - 30 * age; lamp(lit, x, y, 14, '#cdbcff', 0.35); icon(g, a, 'infinity_catalyst', x, y, 16, 1 + (i % 3)); }
  }
};
/** 从催化剂里跳出来、扎向锻造台的那一下，落点交给锻造景 */
export const bornTails = (long: number, spread: number, wide = 9): Tail[] => compass.map((m, i) => ({ angle: Math.PI + (i - 3.5) * spread, long, wide, tip: m.color, curl: (i - 3.5) * spread * 0.7, wave: 0.08 }));
const born = (g: C2, lit: C2, t: number) => {
  if (t < cue.fall) return;
  const at = (x: number): P => { const k = span(x, cue.fall, cue.forge + 0.06); return [lerp(240, 172, k), lerp(135, 118, k) - 66 * Math.sin(Math.PI * k ** 0.9)]; }, k = span(t, cue.fall, cue.forge), turnAt = (x: number) => lerp(-0.7, 0.75, smoothstep01(span(x, cue.fall, cue.forge)));
  const [x, y] = at(t);
  show(g, lit, { view: 'side', x, y, size: lerp(0.5, 1.2, easeOutCubic(Math.min(1, k * 2))), turn: turnAt(t), coat: cosmos, pose: poseTrack([[cue.fall, poses.tuck], [cue.fall + 0.1, poses.fly], [cue.forge - 0.07, poses.strike], [cue.forge, poses.strike]], t), phase: t * 7, whip: lagging(turnAt, t, 0.2), tails: bornTails(66 * easeOutCubic(Math.min(1, k * 1.6)), 0.19) }, 0.35);
};

export const paintGather = (g: C2, lit: C2, t: number) => {
  if (t < cue.hunt) {
    if (t < cue.star - 0.12) leaving(g, lit, t);
    else { const under = sheetOf(), lit2 = sheetOf(); if (t < cue.star + 0.02) { leaving(g, lit, t); tree(under, lit2, t); dither(g, under.canvas, span(t, cue.star - 0.12, cue.star + 0.02)); } else tree(g, lit, t); }
    if (t > cue.leap) {
      const act = perchAct(t), turnAt = (x: number) => perchAct(x).turn, idle = t > cue.star + 0.3 && t < cue.dive;
      if (t < cue.star + 0.1) embers(g, lit, [214, 206], act.at, 130, 3, span(t, cue.leap + 0.1, cue.star + 0.1));
      splash(g, perch[0] + 26, perch[1], (t - cue.star - 0.12) / 0.4, 77, 1.1);
      show(g, lit, { view: 'side', x: act.at[0], y: act.at[1], size: lerp(0.5, 1.7, easeOutCubic(span(t, cue.leap, cue.leap + 0.16))) * lerp(1, perchSize / 1.7, smoothstep01(span(t, cue.leap + 0.25, cue.star + 0.14))) * lerp(1, foxSize / perchSize, smoothstep01(span(t, cue.dive, cue.hunt))), turn: act.turn, pose: act.pose, phase: t * 7, whip: lagging(turnAt, t, 0.2), tails: [{ ...ownTail, angle: Math.PI - (idle ? 0.1 - 0.35 * Math.sin((t - cue.full) * 9) : 0.1), curl: idle ? 0.9 : 0.35 }] }, 0.35);
    }
  } else if (t < cue.unfurl) {
    hunt(g, lit, t);
    if (t < cue.hunt + 0.12) { const from = sheetOf(), l2 = sheetOf(); tree(from, l2, t); dither(g, from.canvas, 1 - span(t, cue.hunt, cue.hunt + 0.12)); show(g, lit, hunter(t), 0); }
  } else { nine(g, lit, t); account(g, t); born(g, lit, t); }
};
