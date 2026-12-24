// 狐火跑单后半：狐狸当锤子，一拍砸出一个无尽锭 → 神匠锻铸之砧上排出合成表，绕着刀一甩尾巴扣一对鞘 → 一跺脚把表跺散，踩着部件跑一遍，把刀的骨架踩齐 → 一跃化进去，变成刀。纯画法，时间是歌里的秒。
import { clamp01, easeInQuad, easeOutCubic, lerp, mod, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import infinityBlock from 'asset:贴图/天陨/无尽块';
import glyphs from 'asset:字体/锻刀/像素字';
import type { GlyphTable } from '@库/界面/像素字表.ts';
import { barAt as b } from '../../../配乐/雨爱.ts';
import { flowAtlas } from '../合成/贴图.ts';
import { ingotSprite, partSprite } from '../锻刀/部件图.ts';
import { pairOf, parts, type Part } from '../锻刀/部件表.ts';
import { bornTails } from './合成景.ts';
import { center, onBlade, paintMelt, slope } from './化刀.ts';
import { beat, canvasOf, compass, cue, deep, dither, dusk, kiln, lagging, lamp, moon, petals, show, span, spring, sprite, tau } from './共用.ts';
import { cosmos, foxSheet, gallop, mixPose, poses, poseTrack, tipOf, type FoxLook } from './狐.ts';
import { H, icon, label, rgb, ring, sheetOf, stars, textWidth, W, type C2, type P } from './像素.ts';

// ── 神匠锻铸之砧：照原样，一张石板台面，底下无尽块打的框和四条腿 ──
const slab = 186, spots = [150, 208, 266, 324] as const, middle = 240;
const bench = (g: C2, lit: C2, t: number, down: number, dip: number) => {
  const y = slab + down + dip, metal = canvasOf(png(infinityBlock)), left = middle - 136, wide = 272;
  if (y > H) return;
  const block = (x: number, top: number, w: number, h: number, dim: number) => { g.drawImage(metal, 0, 0, 16, 16, x, top, w, h); g.fillStyle = `rgba(10,6,34,${dim})`; g.fillRect(x, top, w, h); };
  block(left + 34, y + 38, 34, 70, 0.72); block(left + wide - 68, y + 38, 34, 70, 0.72);
  block(left + 6, y + 14, wide - 12, 26, 0.18); block(left + 6, y + 40, 40, 70, 0.3); block(left + wide - 46, y + 40, 40, 70, 0.3);
  g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(left + 6, y + 14, wide - 12, 1); g.fillStyle = 'rgba(9,6,34,0.8)'; g.fillRect(left + 46, y + 39, wide - 92, 2);
  g.fillStyle = '#1c1735'; g.fillRect(left, y, wide, 14); g.fillStyle = '#6d6694'; g.fillRect(left, y, wide, 2); g.fillStyle = '#3a3360'; g.fillRect(left, y + 2, wide, 3);
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#2a2448' : '#4b4474'; g.fillRect(left + 8 + i * 22, y + 7, 14, 3); }
  lit.save(); lit.globalAlpha = 0.35; lit.drawImage(metal, 0, 0, 16, 16, left + 6, y + 14, wide - 12, 26); lit.restore();
};
/** 第 n 下砸在哪一拍；一共四下，一拍一个锭 */
const hitAt = (n: number) => b(25, n);
const hammerSize = 1.2, pawSpot: P = [33, 36];
const crouched = poses.crouch;
/** 狐狸在砧上的一跳一砸：前爪压着锭停一下 → 蹲 → 弹起来翻到下一个 → 头朝下扎 */
const hammerAt = (t: number): FoxLook => {
  const n = Math.min(3, Math.max(0, Math.floor((t - cue.forge) / beat + 1e-4))), k = (t - hitAt(n)) / beat, go = span(k, 0.24, 1), end = n === 3;
  const turnAt = (x: number) => { const m = Math.min(3, Math.max(0, Math.floor((x - cue.forge) / beat + 1e-4))), q = (x - hitAt(m)) / beat; return q < 0.14 ? 0.78 : q < 0.34 ? lerp(0.78, -0.5, smoothstep01(span(q, 0.14, 0.34))) : m === 3 ? lerp(-0.5, -0.15, smoothstep01(span(q, 0.34, 0.8))) : lerp(-0.5, 0.78, smoothstep01(span(q, 0.42, 0.9))); };
  const pose = poseTrack(end ? [[0, poses.strike], [0.13, poses.strike], [0.24, crouched], [0.36, poses.launch], [0.6, poses.fly], [1.0, poses.tuck], [1.6, poses.tuck]] : [[0, poses.strike], [0.13, poses.strike], [0.24, crouched], [0.35, poses.launch], [0.58, poses.tuck], [0.86, poses.strike], [1, poses.strike]], k), turn = turnAt(t);
  const seat = (i: number): P => { const c = Math.cos(0.78), s = Math.sin(0.78); return [spots[i]! - (pawSpot[0] * c - pawSpot[1] * s) * hammerSize, slab - 14 - (pawSpot[0] * s + pawSpot[1] * c) * hammerSize]; };
  const from = seat(n), to = end ? [346, 64] as const : seat(n + 1), arc = 4 * go * (1 - go);
  return { view: 'side', x: lerp(from[0], to[0], smoothstep01(go)), y: lerp(from[1], to[1], go) - (end ? 14 : 44) * arc + (k < 0.24 ? 5 * Math.sin(Math.PI * span(k, 0.02, 0.24)) : 0), size: hammerSize, turn, pose, coat: cosmos, phase: t * 7, whip: lagging(turnAt, t, 0.2), tails: bornTails(66, 0.19) };
};
/** 收工往下摇的时候台面沉了多少、第 i 个锭离台面飘到哪 */
const panAt = (t: number) => easeInQuad(span(t, b(25, 3.45), b(26, 0.35))) * 130;
const floatAt = (i: number, t: number) => slab + panAt(t) * 0.1 - 13 - easeInQuad(span(t, b(25, 3.4) + i * 0.02, b(26, 0.4))) * 20;
const embered = ['#2a1a5e', '#4a2470', '#8a3a68', '#d0614f'];
const forge = (g: C2, lit: C2, t: number) => {
  const a = flowAtlas(), n = Math.min(3, Math.max(0, Math.floor((t - cue.forge) / beat + 1e-4))), k = (t - hitAt(n)) / beat, hit = Math.exp(-k * 7), pan = panAt(t), top = slab + pan;
  g.drawImage(kiln(), 0, 0); stars(g, 110, 41, 0, pan * 0.3, t);
  moon(g, middle, 112 + pan * 0.25, 104 + 5 * hit, embered); lamp(lit, middle, 150, 170, '#ff7a3a', 0.2 + 0.2 * hit);
  bench(g, lit, t, Math.round(pan), Math.round(4 * hit));
  // 已经打好的锭
  for (let i = 0; i <= n; i++) { const pop = i === n ? spring(k / 0.3, 2.6) : 1, y = floatAt(i, t) + (i === n ? 4 * hit : 0); sprite(g, ingotSprite(), spots[i]!, y, Math.round((32 * pop) / 2) * 2); lamp(lit, spots[i]!, top - 12 - pan * 0.9, 30, '#bfe6ff', 0.3); }
  // 下一个锭的料：中子锭垫底、水晶矩阵锭压在上头，十一颗催化剂绕着卷进来
  for (let m = n; m <= Math.min(3, n + 1); m++) {
    const far = (hitAt(m) - t) / beat; if (far <= 0 || far > 0.86) continue;
    const q = 1 - far / 0.86, x = spots[m]!, close = smoothstep01(span(q, 0, 0.62)), y = top - 12;
    sprite(g, canvasOfItem('neutron_ingot'), lerp(x - 90, x, close), lerp(y - 74, y, easeInQuad(close)), 32); sprite(g, canvasOfItem('crystal_matrix_ingot'), lerp(x + 90, x, close), lerp(y - 96, y - 13, easeInQuad(close)), 32);
    for (let i = 0; i < 11; i++) { const turn = (i / 11) * tau + q * 7, r = lerp(74, 5, smoothstep01(span(q, 0.1, 0.94))), px = x + Math.cos(turn) * r, py = y - 24 + Math.sin(turn) * r * 0.55; lamp(lit, px, py, 12, '#cdbcff', 0.35); icon(g, a, 'infinity_catalyst', px, py, 16, 1 + (i % 3)); }
  }
  if (hit > 0.03) {
    const x = spots[n]!, r = mulberry32(40 + n);
    ['#ff6f7e', '#ffd46a', '#8ff0b0', '#7cc4ff'].forEach((c, i) => { const q = 24 + 180 * (1 - Math.exp(-k * 5)) - i * 4; g.save(); g.globalAlpha = Math.min(1, 1.6 * hit); g.translate(x, top - 2); g.scale(1, 0.26); ring(g, 0, 0, q, 4, c); g.restore(); });
    for (let i = 0; i < 100; i++) { const d = -Math.PI * (0.03 + 0.94 * r()), v = 40 + 190 * r() ** 1.5, q = 1 - Math.exp(-(k + 0.03) * 6), px = x + Math.cos(d) * v * q, py = top - 8 + Math.sin(d) * v * q * 0.85 + 90 * k * k, c = ['#fff6d8', '#ffc05a', '#ff7a3a', '#9fe8ff', '#ff6fae'][i % 5]!, long = Math.max(1, Math.round(9 * (1 - k))); for (let j = 0; j < long; j++) { g.fillStyle = c; g.fillRect(Math.round(px - Math.cos(d) * j * 1.5), Math.round(py - Math.sin(d) * j * 1.5), j < 3 ? 2 : 1, j < 3 ? 2 : 1); } lit.fillStyle = c; lit.fillRect(Math.round(px) - 1, Math.round(py) - 1, 4, 4); }
  }
};
const items = new Map<string, ReturnType<typeof ingotSprite>>();
/** 图集里的一样东西切成单张 */
const canvasOfItem = (name: string) => { let p = items.get(name); if (!p) { const at = flowAtlas(), s = at.sprites[name]!, px = new Uint8Array(s.size * s.size * 4); for (let y = 0; y < s.size; y++) px.set(at.px.subarray(((s.y + y) * at.w + s.x) * 4, ((s.y + y) * at.w + s.x + s.size) * 4), y * s.size * 4); items.set(name, (p = { w: s.size, h: s.size, px })); } return p; };

// ── 合成表：九乘九里斜着一把插在鞘里的刀，柄在右上，鞘尾在左下 ──
/** 排合成表的时候月亮压暗，细细的部件才看得清 */
const dim = ['#17104a', '#1f1660', '#291d78', '#33268e'], night0 = ['#0f0b38', '#130e44', '#181250', '#1e165e'];
const blend = (a: string, z: string, k: number) => { const p = rgb(a), q = rgb(z); return `#${[0, 1, 2].map((i) => Math.round(lerp(p[i]!, q[i]!, k)).toString(16).padStart(2, '0')).join('')}`; };
/** 一格多大（粒）。部件放大三倍，镡四倍，一把刀从右上角顶到左下角 */
const cell = 29, sizeOf = (p: Part) => (p.size > 30 ? 64 : 48);
/** 镜头跟着狐狸走：先凑近柄头，一拍一格往下带；踩回柄头再抬上去；合鞘的时候慢慢放平，整把正好撑满画面 */
const drift = (t: number): P => {
  const stops: readonly (readonly [number, number, number])[] = [[b(26), -64, 72], [b(26, 1.35), -64, 72], [b(26, 1.95), -8, 40], [b(26, 2.3), -8, 40], [b(26, 2.9), 46, -2], [b(26, 3.25), 46, -2], [b(26, 3.9), 78, -20], [b(27, 0.3), 78, -20], [b(27, 1.2), -40, 54], [b(27, 1.7), -30, 40], [b(28, 0.1), 0, 0]];
  let i = 0; while (i < stops.length - 2 && t >= stops[i + 1]![0]) i++;
  const [p, q] = [stops[i]!, stops[i + 1]!], k = smoothstep01(span(t, p[0], q[0])); return [lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
};
const tableAt = (t: number): P => { const [x, y] = drift(t); return [Math.round(240 + x), Math.round(135 + y)]; };
const seatOf = (p: Pick<Part, 'x' | 'y'>, t: number): P => { const [x, y] = tableAt(t); return [x + (p.x - 4) * cell, y + (p.y - 4) * cell]; };
/** 每一件几时落格：四个锭一拍一个打成柄头、镡、刀条、鞘尾；狐狸往上跑一趟，踩出其余的刀条和柄；再绕着刀往下转，半拍合上一对鞘，转到底扎紧下绪 */
const placeAt = (p: Part, i: number): number => (i < 4 ? b(26, i + 1) : i < 11 ? b(27, 0.32 + ((p.x + (8 - p.y)) / 2 - 1) * 0.15) : p.size < 18 ? b(28) : b(27, 1.5 + 0.5 * pairOf(p)));
const placed = parts.map(placeAt);
const forgeAtlas = () => ({ ...flowAtlas(), glyphs: glyphs as unknown as GlyphTable });
const small = 0.95, stampAt = onBlade(0.05, -34);
/** 绕着刀转到第几个半圈（0 起）：整数那一刻在刀的一边，尾巴甩出去，鞘就合上一对 */
const windAt = (t: number) => (t - b(27, 1.5)) / (0.5 * beat);
/** 狐狸在合成表上的路：右上柄头 → 一拍一跳往左下 → 掉头往上跑 → 绕着刀一圈圈转下来 → 停在鞘尾边上 */
const onTable = (t: number): FoxLook & { behind?: boolean } => {
  const feet = (p: Pick<Part, 'x' | 'y'>): P => { const [x, y] = seatOf(p, t); return [x, y - 9 - 29 * small]; }, stops = parts.slice(0, 4).map(feet), wave = lagging((x) => 0.3 * Math.sin(x * 9), t, 0.2), tails = bornTails(60, 0.17, 9), base = { view: 'side', coat: cosmos, phase: t * 7 } as const;
  if (t < b(26, 1)) { const k = span(t, b(26), b(26, 1)), [x, y] = stops[0]!; return { ...base, x: lerp(346, x + 2, smoothstep01(k)), y: lerp(64, y, k) - 12 * Math.sin(Math.PI * k), size: lerp(hammerSize, small, k), turn: lerp(-0.15, 0.3, k), pose: poseTrack([[0, poses.tuck], [0.7, poses.tuck], [1, poses.land]], k), whip: wave, tails }; }
  if (t < b(27)) {
    const n = Math.floor((t - b(26, 1)) / beat + 1e-4), k = (t - b(26, 1 + n)) / beat, go = span(k, 0.26, 1), from = stops[n]!, to = stops[Math.min(3, n + 1)]!;
    return { ...base, flip: k > 0.2 || n > 0, x: lerp(from[0], to[0], go), y: lerp(from[1], to[1], go ** 1.3) - (n ? 34 : 18) * 4 * go * (1 - go), size: small, turn: -lerp(-0.2, 0.55, smoothstep01(go)) * (go > 0 ? 1 : 0), pose: poseTrack([[0, poses.land], [0.12, crouched], [0.26, crouched], [0.36, poses.launch], [0.6, poses.tuck], [0.88, poses.strike], [1, poses.land]], k), whip: wave, tails };
  }
  const mouth = seatOf({ x: 4.5, y: 3.5 }, t), end = seatOf({ x: 0.5, y: 7.5 }, t);
  if (t < b(27, 1.5)) {
    const k = span(t, b(27, 0.12), b(27, 1.32)), c = ((t - b(27, 0.12)) / beat) * 1.6, go = smoothstep01(span(t, b(27), b(27, 0.3))), from = stops[3]!, to = stops[0]!, off = smoothstep01(span(t, b(27, 1.12), b(27, 1.5))), run: P = [lerp(from[0], to[0], k) - 18 * go, lerp(from[1], to[1], k) - 12 * go];
    // 跑到柄头一拧身，翻进绕刀的圈里
    return { ...base, x: lerp(run[0], mouth[0] - 36, off) - 10 * Math.sin(Math.PI * off), y: lerp(run[1], mouth[1] - 36, off) - 14 * Math.sin(Math.PI * off), size: lerp(small, 0.85, off), turn: lerp(-0.78 * go, 0.785, off), pose: mixPose(mixPose(crouched, gallop(c), go), poses.tuck, off), whip: lagging((x) => 0.4 * Math.sin((x / beat) * 1.6 * tau), t, 0.2), tails, stretch: [lerp(1, 0.55, easeInQuad(off)), 1] };
  }
  const u = windAt(t), down = clamp01(u / 4), swing = -Math.cos(Math.PI * u), speed = Math.sin(Math.PI * u), over = 50;
  if (u < 5) {
    // 横着是绕圈的一边到另一边，深浅看大小；背向镜头那半圈从刀后面过
    const back = Math.sin(Math.PI * u) > 0, size = 0.88 - 0.13 * Math.sin(Math.PI * u), line: P = [lerp(mouth[0], end[0], down), lerp(mouth[1], end[1], down)], out = smoothstep01(u - 4), rest = seatOf({ x: -0.62, y: 6.55 }, t);
    const spot: P = [line[0] + swing * over * 0.72, line[1] + swing * over * 0.72], flip = speed < 0, thin = Math.max(0.55, Math.abs(speed) ** 0.7), face = mixPose(poses.tuck, poses.fly, Math.abs(speed) ** 1.5);
    if (u >= 4) return { ...base, flip: out < 0.4, x: lerp(spot[0], rest[0], out), y: lerp(spot[1], rest[1], out) - 26 * Math.sin(Math.PI * out), size: lerp(0.88, small, out), turn: lerp(0.785, 0, out), pose: poseTrack([[0, poses.tuck], [0.35, poses.fly], [0.7, poses.tuck], [1, poses.land]], u - 4), whip: (s) => 1.1 * s * Math.sin(Math.PI * out) - 0.25 * s, tails, stretch: [lerp(Math.max(0.55, Math.abs(1 - 2 * Math.min(1, out * 1.25))), 1, out), 1], behind: false };
    return { ...base, behind: back, flip, x: spot[0], y: spot[1], size, turn: 0.785, pose: face, whip: (s) => (flip ? -1 : 1) * 1.15 * s * s * Math.cos(Math.PI * u) * (Math.floor(u + 0.5) % 2 ? 1 : -1), tails, stretch: [thin, 1] };
  }
  // 扎紧了：八条尾巴得意地一扇，跟着往上一窜，落下来一跺，整张表就散了
  const rest = seatOf({ x: -0.62, y: 6.55 }, t), since = (t - b(28)) / beat, fan = Math.sin(Math.PI * clamp01(since / 0.8)), dip = Math.exp(-since * 7) * 5, up = span(since, 0.6, 1.4);
  return { ...base, x: lerp(rest[0], stampAt[0], smoothstep01(up)), y: lerp(rest[1], stampAt[1], up) + dip - 58 * 4 * up * (1 - up), size: lerp(small, 1.1, up), turn: up > 0 ? lerp(-0.35, 0.35, smoothstep01(up)) * Math.sin(Math.PI * up) ** 0.5 : 0, pose: poseTrack([[0, poses.land], [0.3, { ...poses.stand, head: [1, -3, -0.3], ear: -0.1 }], [0.42, poses.stand], [0.6, crouched], [0.74, poses.launch], [1, poses.tuck], [1.28, poses.strike], [1.4, poses.land]], since), whip: (s) => 0.35 * s * Math.sin(t * 13 - s * 3) + 0.5 * s * Math.sin(Math.PI * up), tails: bornTails(lerp(60, 66, up) + 14 * fan, 0.17 + 0.16 * fan, 9 + 2 * fan) };
};
/** 贴着部件的物品提示框 */
const tooltip = (g: C2, text: string, x: number, y: number, k: number) => { const a = forgeAtlas(), w = textWidth(a, text) * 2, left = Math.round(Math.min(W - w - 10, x)), top = Math.round(Math.min(H - 26, y) + 8 * (1 - easeOutCubic(k))); g.fillStyle = 'rgba(16,4,38,0.9)'; g.fillRect(left - 5, top - 4, w + 8, 23); g.fillStyle = '#5a2fd0'; g.fillRect(left - 5, top - 4, w + 8, 1); g.fillRect(left - 5, top + 18, w + 8, 1); label(g, a, text, left, top, '#ff7d7d', 2); };
/** 砸一锭月亮跟着亮一下，鞘合上一对再亮一级；整把齐了又亮一下 */
const bright = (t: number) => placed.slice(0, 4).reduce((sum, at) => sum + (t < at ? 0 : 0.03 + 0.16 * Math.exp(((at - t) / beat) * 4)), 0) + 0.1 * Math.max(0, Math.min(5, Math.floor(windAt(t) + 1))) + 0.35 * span(t, b(28), b(28, 0.12)) * (1 - span(t, b(28, 0.2), cue.gather));
/** 整张九乘九的表：一块暗底、细格子、一圈边 */
const board = (g: C2, t: number, k: number) => {
  const [x, y] = tableAt(t), half = 4.5 * cell, side = 2 * half + 10, left = x - half - 5, top = y - half - 5; if (k <= 0) return;
  g.globalAlpha = 0.5 * k; g.fillStyle = '#0d0932'; g.fillRect(left, top, side, side); g.fillStyle = '#7f6cf0'; for (const [px, py, w, h] of [[0, 0, side, 1], [0, side - 1, side, 1], [0, 0, 1, side], [side - 1, 0, 1, side]] as const) g.fillRect(left + px, top + py, w, h);
  g.globalAlpha = 0.16 * k; g.fillStyle = '#a99bf0'; for (let i = 0; i <= 9; i++) { g.fillRect(left + 5 + i * cell, top + 5, 1, 2 * half); g.fillRect(left + 5, top + 5 + i * cell, 2 * half, 1); } g.globalAlpha = 1;
};
const crafting = (g: C2, lit: C2, t: number) => {
  const open = span(t, b(26, 0.1), b(26, 0.7)), whole = span(t, b(28), b(28, 0.3)), glow = whole * (1 - span(t, b(28, 0.3), b(28, 1.3))), [dx, dy] = drift(t), lean = smoothstep01(span(t, b(26), b(26, 0.8)));
  g.drawImage(kiln(), 0, 0); const over = sheetOf(); over.drawImage(deep(), 0, 0); dither(g, over.canvas, span(t, b(26, 0.1), b(26, 0.9)), 3);
  stars(g, 170, 41, dx * 0.2 * lean, lerp(panAt(b(26)) * 0.3, 49 + dy * 0.2, lean), t); moon(g, middle + dx * 0.35 * lean, lerp(112 + panAt(b(26)) * 0.25, 136 + dy * 0.35, lean), lerp(104, 128, lean), dim.map((c, i) => blend(blend(embered[i]!, c, lean), dusk[i]!, bright(t)))); lamp(lit, middle, 150, 170, '#ff7a3a', 0.2 * (1 - lean)); lamp(lit, middle + dx * 0.35, 136 + dy * 0.35, 200, '#6b5cff', 0.3 * lean + 0.2 * glow);
  petals(g, Math.round(26 * lean), 12, t, 0.5);
  board(g, t, smoothstep01(open));
  parts.forEach((p, i) => { const from = b(26, 0.15) + ((8 - p.x + p.y) / 16) * 0.7 * beat, k = spring((t - from) / 0.14, 2); if (t < from) return; const [x, y] = seatOf(p, t), s = Math.round((cell - 3) * k), on = t > placed[i]!; g.fillStyle = on ? 'rgba(18,12,58,0.55)' : 'rgba(18,12,58,0.8)'; g.fillRect(x - s / 2, y - s / 2, s, s); g.fillStyle = on ? 'rgba(169,155,240,0.25)' : 'rgba(169,155,240,0.6)'; g.fillRect(x - s / 2, y - s / 2, s, 1); g.fillRect(x - s / 2, y + s / 2 - 1, s, 1); g.fillRect(x - s / 2, y - s / 2, 1, s); g.fillRect(x + s / 2 - 1, y - s / 2, 1, s); });
  const fox = onTable(t);
  if (fox.behind) show(g, lit, fox, 0.3);
  const drawPart = (p: Part, i: number) => {
    const at = placed[i]!, since = (t - at) / beat, [sx, sy] = seatOf(p, t), nudge = p.nudge ?? [0, 0], px = sx + (nudge[0] * cell) / 18, py = sy + (nudge[1] * cell) / 18, pair = i >= 11 && p.size >= 18;
    if (pair && since > -0.42 && since < 0) { // 鞘：尾巴尖甩出来，两片从两边合上
      const k = span(since, -0.42, 0), dir = p.of === 'back' ? 1 : -1, tip = tipOf(fox, (pairOf(p) * 2 + (dir > 0 ? 1 : 0)) % 8), far: P = [px + dir * 60, py + dir * 60], q = easeOutCubic(span(k, 0, 0.5)), e = easeInQuad(span(k, 0.5, 1)), x = lerp(lerp(tip[0], far[0], q), px, e), y = lerp(lerp(tip[1], far[1], q), py, e), m = compass[(pairOf(p) * 2 + (dir > 0 ? 1 : 0)) % 8]!;
      lamp(lit, x, y, 34, m.color, 0.6); sprite(g, partSprite(p.sheetRow, t), x, y, sizeOf(p), Math.PI + dir * (1 - e) * 1.2); return;
    }
    if (since < 0) return;
    const pop = Math.exp(-since * 7);
    g.save(); g.translate(Math.round(px), Math.round(py)); if (p.flip) g.scale(-1, 1); sprite(g, partSprite(p.sheetRow, t), 0, 0, Math.round((sizeOf(p) * (1 + 0.25 * pop)) / 2) * 2, p.flip ? -Math.PI : Math.PI); g.restore();
    lamp(lit, px, py, 26 + 30 * pop, i < 4 ? '#fff0c8' : p.ink, 0.12 + 0.6 * pop + 0.3 * glow);
    if (since < 0.4 && (i < 11 || p.of === 'back')) { const mid: P = pair ? [px - 0.5 * cell, py - 0.5 * cell] : [px, py]; ring(g, mid[0], mid[1], 12 + (pair ? 44 : 30) * easeOutCubic(since * 2.5), 2, i < 4 ? '#ffd46a' : pair ? compass[(pairOf(p) * 2) % 8]!.color : '#a99bf0'); }
  };
  // 先鞘后刀：鞘包在外头，刀条从中间露着
  parts.forEach((p, i) => { if (i >= 11) drawPart(p, i); }); parts.forEach((p, i) => { if (i < 11) drawPart(p, i); });
  // 整把齐了：一道光从鞘尾扫到柄头
  if (whole > 0) { const q = lerp(-0.1, 1.15, easeOutCubic(span(t, b(28), b(28, 0.8)))); parts.forEach((p) => { const k = Math.max(0, 1 - Math.abs(1 - (8 - p.x + p.y) / 16 - q) / 0.1); if (k > 0) { const [x, y] = seatOf(p, t); lamp(lit, x, y, 44, '#fff6d8', 0.7 * k); } }); }
  // 四个锭从砧上飞过来，落格当场打成部件
  for (let i = 0; i < 4; i++) { const k = span(t, placed[i]! - 0.8 * beat, placed[i]!), [x, y] = seatOf(parts[i]!, t); if (t >= placed[i]!) continue; const from: P = [spots[i]!, lerp(floatAt(i, b(26)), 232 - i * 2, smoothstep01(span(t, b(26), b(26, 0.7))))], px = lerp(from[0], x, smoothstep01(k)), py = lerp(from[1], y, k) - 40 * Math.sin(Math.PI * k); lamp(lit, px, py, 30, '#bfe6ff', 0.4); sprite(g, ingotSprite(), px, py, 32); }
  if (!fox.behind) show(g, lit, fox, 0.32);
  const tag = parts.findIndex((_, i) => i < 4 && t >= placed[i]! && t < placed[i]! + 0.92 * beat);
  if (tag >= 0) { const [x, y] = seatOf(parts[tag]!, t); tooltip(g, parts[tag]!.name, x + 34, y + 12, span(t, placed[tag]!, placed[tag]! + 0.12)); }
};

// ── 部件散开、放大；狐狸踩着它们跑上去，踩一件归位一件，刀的骨架就齐了 ──
const place = (p: Part) => 1 - (8 - p.x + p.y) / 16;
const runner = (t: number): FoxLook => {
  const start = stampAt, look = { view: 'side', coat: cosmos, phase: t * 7, tails: bornTails(66, 0.17) } as const;
  if (t < cue.run) { // 跺下去压低，看着部件散开，蓄着力
    const k = (t - cue.gather) / beat;
    return { ...look, x: start[0], y: start[1] + 6 * Math.sin(Math.PI * span(k, 0, 0.4)), size: 1.1, turn: -0.3 * smoothstep01(span(k, 0.55, 1)), pose: poseTrack([[0, poses.land], [0.2, crouched], [0.5, poses.stand], [0.8, crouched], [1, crouched]], k), whip: (s) => 0.3 * s * Math.sin(t * 11 - 3 * s) };
  }
  const c = (t - cue.run) / beat, go = span(t, cue.run, cue.jump), s = lerp(0.05, 0.72, go ** 1.12), p = gallop(c + 0.12), [x, y] = onBlade(s, -33 - p.lift * 1.1);
  if (t < cue.jump) return { ...look, x, y, size: 1.1, turn: -slope, pose: mixPose(crouched, p, span(t, cue.run, cue.run + 0.1)), whip: lagging((q) => 0.4 * Math.sin(tau * ((q - cue.run) / beat) - 0.5), t, 0.2) };
  // 蹬着柄头一跃，在空中越拉越长，顺着刀的方向平躺下来
  const k = span(t, cue.jump, cue.melt), m = span(t, cue.melt, cue.shaped), e = smoothstep01(k), from = onBlade(0.72, -33), over = 16 * Math.sin(Math.PI * k ** 0.8), to = onBlade(0.57, -4), long = lerp(1, 1.62, easeOutCubic(span(t, cue.jump + 0.1, cue.melt + 0.14)));
  return { ...look, x: lerp(from[0], to[0], e), y: lerp(from[1], to[1], e) - over * 0.8, size: lerp(1.1, 1.44, e), stretch: [long, lerp(1, 0.66, e) * lerp(1, 0.8, m)], turn: -slope - 0.16 * Math.sin(Math.PI * k) * (1 - k), pose: mixPose(gallop(3.02), poses.fly, smoothstep01(k * 3)), tails: bornTails(66, lerp(0.17, 0.055, e), lerp(9, 7, e)), whip: (q) => 0.24 * (1 - k) * q * Math.sin(t * 12 - 3 * q) };
};
const joining = (g: C2, lit: C2, t: number) => {
  const drift = (t - cue.gather) * 40, loose = smoothstep01(span(t, cue.gather, cue.gather + 0.75 * beat)), k = span(t, cue.run, cue.jump), s0 = lerp(0.05, 0.72, k ** 1.12) + 0.4 * span(t, cue.jump, cue.jump + 0.6 * beat), after = (t - cue.blade) / beat, calm = smoothstep01(span(t, cue.jump, cue.shaped));
  g.drawImage(deep(), 0, 0); stars(g, 220, 41, -drift * 1.4, 49 + drift, t);
  const day = lerp(bright(cue.gather), 1, smoothstep01(span(t, cue.gather, cue.jump))), hush = 0.8 * smoothstep01(span(t, cue.melt - 0.1, cue.shaped)) * (after < 0 ? 1 : 0); moon(g, middle, lerp(136, 140, loose), lerp(128, 116 + 8 * calm, loose), dim.map((c, i) => blend(blend(c, dusk[i]!, day), night0[i]!, hush))); lamp(lit, middle, 140, 200, '#6b5cff', 0.3 * (1 - hush));
  // 斜贯画面的一道天河，跟刀一个方向，变刀的时候往刀上收
  const r = mulberry32(8); g.globalAlpha = loose; for (let i = 0; i < 1300; i++) { const q = mod(r() + (t - cue.gather) * 0.05 * (0.5 + r()), 1), off = (r() + r() + r() - 1.5) * lerp(64, 30, calm), [x, y] = onBlade(lerp(-0.4, 1.4, q), off), far = Math.abs(off); g.fillStyle = far < 12 ? '#cfd4ff' : far < 28 ? '#7f6cf0' : '#5246bd'; g.fillRect(Math.round(x), Math.round(y), 1, 1); } g.globalAlpha = 1;
  board(g, cue.gather, 1 - smoothstep01(span(t, cue.gather, cue.gather + 0.35 * beat)));
  const melt = span(t, cue.melt, cue.shaped), fox = runner(t), stamp = span(t, cue.gather, cue.gather + 0.6 * beat);
  if (stamp < 1) ['#ff6f7e', '#ffd46a', '#8ff0b0', '#7cc4ff'].forEach((c, i) => { g.save(); g.globalAlpha = 1 - stamp; g.translate(stampAt[0] + 14, stampAt[1] + 32); g.scale(1, 0.3); ring(g, 0, 0, 14 + 200 * easeOutCubic(stamp) - i * 5, 4, c); g.restore(); });
  // 狐狸一跃起，排好的骨架就往它身子里收，化刀之前收干净，不留叠影
  const absorb = smoothstep01(span(t, cue.jump + 0.1 * beat, cue.melt - 0.05 * beat));
  if (absorb < 1) parts.forEach((p, i) => {
    const s = place(p), [x0, y0] = seatOf(p, cue.gather), dir = i % 2 ? 1 : -1, off = ((p.x + p.y - 8) / 2) * 24, home = onBlade(lerp(lerp(0.05, 0.95, s), 0.55, absorb * 0.35), lerp(off * 0.62, -4, absorb)), passed = k > 0 ? smoothstep01(span(s0, s - 0.1, s + 0.03)) : 0, gone = passed ** 2, wild: P = [home[0] + dir * (18 + (i % 4) * 17) + 8 * Math.sin(t * 2.4 + i), home[1] + dir * (30 + (i % 3) * 19) + 7 * Math.cos(t * 2.1 + i * 2)];
    const x = lerp(lerp(x0, wild[0], loose), home[0], gone), y = lerp(lerp(y0, wild[1], loose), home[1], gone), turn = Math.PI + loose * (1 - gone) * dir * (0.9 + 0.5 * Math.sin(t * 1.7 + i)) + loose * (Math.PI / 4 - slope), hit = passed >= 1 ? Math.exp(-(s0 - s - 0.03) * 16) : 0;
    sprite(g, partSprite(p.sheetRow, t), x, y, Math.max(2, Math.round((lerp(sizeOf(p), 38, gone) * (1 - 0.7 * absorb)) / 2) * 2), turn); lamp(lit, x, y, 24 + 18 * hit, passed >= 1 ? '#ffe2a0' : p.ink, (0.2 + 0.5 * hit) * (1 - absorb)); if (hit > 0.1 && t < cue.jump && i % 3 === 0) ring(g, x, y, 8 + 26 * (1 - hit), 2, '#ffd98a');
  });
  if (t < cue.melt) show(g, lit, fox, 0.34);
  else if (after < 0) {
    const thin = span(t, cue.melt, cue.melt + 0.42 * beat), grow = span(t, cue.melt + 0.44 * beat, cue.melt + 1.28 * beat), color = smoothstep01(span(t, cue.melt + 0.95 * beat, cue.blade - 0.02));
    lamp(lit, center[0], center[1], 190, '#8f7bff', 0.3 * melt * (1 - 0.7 * color)); paintMelt(g, lit, foxSheet(fox), thin, grow, color, t);
  }
  // 成刀：全段最亮的一下，只有这一次
  if (after >= 0) {
    const q = easeOutCubic(clamp01(after)), fade = Math.exp(-after * 2.4);
    lamp(lit, center[0], center[1], 250, '#c86bff', 0.75 * fade); for (let i = 0; i <= 12; i++) { const [x, y] = onBlade(i / 12); lamp(lit, x, y, 58, '#d9b8ff', 0.8 * fade); }
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.34 * Math.exp(-after * 3); for (let i = 0; i < 16; i++) { const a0 = (i / 16) * tau + 0.12 * after - slope, w = i % 2 ? 0.05 : 0.1, far = 340; g.fillStyle = compass[i % 8]!.color; g.beginPath(); g.moveTo(center[0], center[1]); g.lineTo(center[0] + Math.cos(a0 - w) * far, center[1] + Math.sin(a0 - w) * far); g.lineTo(center[0] + Math.cos(a0 + w) * far, center[1] + Math.sin(a0 + w) * far); g.fill(); } g.restore();
    compass.forEach((m, i) => ring(g, center[0], center[1], 26 + 300 * q + i * 4, 4, m.color));
    const rays2 = mulberry32(19); for (let i = 0; i < 70; i++) { const s = rays2(), dir = rays2() > 0.5 ? 1 : -1, v = 30 + 150 * rays2(), [x, y] = onBlade(s, dir * v * q), long = Math.round(16 * (1 - after)); if (long > 0) for (let j = 0; j < long; j++) { const [dx, dy] = onBlade(s, dir * (v * q - j * 2)); g.fillStyle = compass[i % 8]!.color; g.fillRect(Math.round(dx), Math.round(dy), 2, 2); } lit.fillStyle = compass[i % 8]!.color; lit.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); }
  }
};
/** 像素世界一块块化成花瓣往外掉，露出底下的教堂前：从刀的两边往外化 */
export const crumble = (g: C2, lit: C2, t: number) => {
  const k = span(t, cue.crumble, cue.gone); if (k <= 0) return;
  const size = 10, flakes: [number, number, number, number][] = [];
  for (let y = 0; y < H; y += size) for (let x = 0; x < W; x += size) {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, h = n - Math.floor(n), off = Math.abs((x - center[0]) * Math.sin(slope) + (y - center[1]) * Math.cos(slope)) / 220, go = k * 1.7 - off * 0.7 - h * 0.45;
    if (go <= 0) continue; g.clearRect(x, y, size, size); lit.clearRect(x, y, size, size); if (go < 0.55 && h > 0.35) flakes.push([x, y, go / 0.55, h]);
  }
  for (const [x, y, q, h] of flakes) { const s = Math.max(1, Math.round(7 * (1 - q))); g.fillStyle = h > 0.7 ? '#ff9dbb' : h > 0.5 ? '#c9b4f2' : '#d9628f'; g.fillRect(Math.round(x + 5 + 40 * q * (h - 0.5)), Math.round(y + 5 + 60 * q * q), s + 1, s); }
};
export const paintForge = (g: C2, lit: C2, t: number) => {
  if (t < cue.table) { forge(g, lit, t); show(g, lit, hammerAt(t), 0.32); }
  else if (t < cue.gather) { crafting(g, lit, t); if (t < b(26, 0.35)) { bench(g, lit, t, Math.round(panAt(t)), 0); } }
  else { joining(g, lit, t); crumble(g, lit, t); }
};
