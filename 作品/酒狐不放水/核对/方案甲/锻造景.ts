// 狐火跑单后半：狐狸当锤子，一拍砸出一个无尽锭 → 神匠锻铸之砧上排出合成表 → 踩着部件跑一遍，把刀的骨架踩齐 → 一跃化进去，变成刀。纯画法，时间是歌里的秒。
import { clamp01, easeInQuad, easeOutCubic, lerp, mod, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import infinityBlock from 'asset:贴图/天陨/无尽块';
import glyphs from 'asset:字体/锻刀/像素字';
import type { GlyphTable } from '@库/界面/像素字表.ts';
import { barAt as b } from '../../配乐/雨爱.ts';
import { flowAtlas } from '../../场/1-教堂前/合成/贴图.ts';
import { ingotSprite, partSprite } from '../../场/1-教堂前/锻刀/部件图.ts';
import { pairOf, parts, type Part } from '../../场/1-教堂前/锻刀/部件表.ts';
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
const forge = (g: C2, lit: C2, t: number) => {
  const a = flowAtlas(), n = Math.min(3, Math.max(0, Math.floor((t - cue.forge) / beat + 1e-4))), k = (t - hitAt(n)) / beat, hit = Math.exp(-k * 7), pan = easeInQuad(span(t, b(25, 3.45), b(26, 0.35))) * 130, top = slab + pan;
  g.drawImage(kiln(), 0, 0); stars(g, 110, 41, 0, pan * 0.3, t);
  moon(g, middle, 112 + pan * 0.25, 104 + 5 * hit, ['#2a1a5e', '#4a2470', '#8a3a68', '#d0614f']); lamp(lit, middle, 150, 170, '#ff7a3a', 0.2 + 0.2 * hit);
  bench(g, lit, t, Math.round(pan), Math.round(4 * hit));
  // 已经打好的锭
  for (let i = 0; i <= n; i++) { const pop = i === n ? spring(k / 0.3, 2.6) : 1, lift = easeInQuad(span(t, b(25, 3.4) + i * 0.02, b(26, 0.4))) * 20; sprite(g, ingotSprite(), spots[i]!, top - 13 - lift - pan * 0.9 + (i === n ? 4 * hit : 0), Math.round((32 * pop) / 2) * 2); lamp(lit, spots[i]!, top - 12 - pan * 0.9, 30, '#bfe6ff', 0.3); }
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
const cell = 22, table: P = [240, 160];
const seatOf = (p: Pick<Part, 'x' | 'y'>): P => [table[0] + (p.x - 4) * cell, table[1] + (p.y - 4) * cell];
const sizeOf = (p: Part) => (p.size > 30 ? 48 : p.size < 18 ? 24 : 32);
/** 每一件几时落格：四个锭一拍一个打成柄头、镡、刀条、鞘尾；狐狸往上跑一趟，踩出其余的刀条和柄；鞘从鞘口往鞘尾一对对合上 */
const placeAt = (p: Part, i: number): number => (i < 4 ? b(26, i + 1) : i < 11 ? b(27, 0.62 + ((p.x + (8 - p.y)) / 2 - 1) * 0.2) : p.size < 18 ? b(28) : b(27, 2.45 + 0.28 * pairOf(p)));
const placed = parts.map(placeAt);
const forgeAtlas = () => ({ ...flowAtlas(), glyphs: glyphs as unknown as GlyphTable });
/** 狐狸在合成表上的路：右上柄头 → 一拍一跳往左下 → 掉头往上跑 → 蹲在柄头上看尾巴把鞘合上 */
const onTable = (t: number): FoxLook => {
  const size = 0.86, feet = (p: Pick<Part, 'x' | 'y'>): P => { const [x, y] = seatOf(p); return [x, y - 6 - 29 * size]; }, stops = parts.slice(0, 4).map(feet), wave = lagging((x) => 0.3 * Math.sin(x * 9), t, 0.2), tails = bornTails(58, 0.17, 8.5);
  if (t < b(26, 1)) { const k = span(t, b(26), b(26, 1)), [x, y] = stops[0]!; return { view: 'side', x: lerp(346, x + 2, smoothstep01(k)), y: lerp(64, y, k) - 12 * Math.sin(Math.PI * k), size: lerp(hammerSize, size, k), turn: lerp(-0.15, 0.3, k), pose: poseTrack([[0, poses.tuck], [0.7, poses.tuck], [1, poses.land]], k), coat: cosmos, phase: t * 7, whip: wave, tails }; }
  if (t < b(27)) {
    const n = Math.floor((t - b(26, 1)) / beat + 1e-4), k = (t - b(26, 1 + n)) / beat, go = span(k, 0.26, 1), from = stops[n]!, to = stops[Math.min(3, n + 1)]!;
    return { view: 'side', flip: k > 0.2 || n > 0, x: lerp(from[0], to[0], go), y: lerp(from[1], to[1], go ** 1.3) - 30 * 4 * go * (1 - go), size, turn: -lerp(-0.2, 0.55, smoothstep01(go)) * (go > 0 ? 1 : 0), pose: poseTrack([[0, poses.land], [0.12, crouched], [0.26, crouched], [0.36, poses.launch], [0.6, poses.tuck], [0.88, poses.strike], [1, poses.land]], k), coat: cosmos, phase: t * 7, whip: wave, tails };
  }
  if (t < b(27, 2.2)) {
    const k = span(t, b(27, 0.4), b(27, 2.1)), e = k, from = stops[3]!, to = stops[0]!, c = ((t - b(27, 0.4)) / beat) * 1.5, run = gallop(c), go = smoothstep01(span(t, b(27, 0.15), b(27, 0.6))) * (1 - smoothstep01(span(t, b(27, 1.9), b(27, 2.2))));
    return { view: 'side', x: lerp(from[0], to[0], e) - 14 * go, y: lerp(from[1], to[1], e) - 10 * go, size, turn: -0.72 * go, pose: mixPose(t < b(27, 1) ? crouched : poses.stand, run, go), coat: cosmos, phase: t * 7, whip: lagging((x) => 0.4 * Math.sin((x / beat) * 1.5 * tau), t, 0.2), tails };
  }
  const [x, y] = stops[0]!, bob = Math.sin(((t - b(27, 2.45)) / (0.28 * beat)) * Math.PI) ** 2 * (t < b(27, 3.9) && t > b(27, 2.45) ? 1 : 0);
  return { view: 'side', flip: true, x: x + 4, y: y + 1.5 * bob, size, turn: 0, pose: { ...poses.stand, head: [0, 2 + 2 * bob, 0.22], ear: 0.18 * bob }, coat: cosmos, phase: t * 7, whip: (s) => 0.35 * s * Math.sin(t * 14 - s * 3), tails: bornTails(58 + 5 * bob, 0.21 + 0.03 * bob, 8.5) };
};
const crafting = (g: C2, lit: C2, t: number) => {
  const open = span(t, b(26, 0.1), b(26, 0.7)), whole = span(t, b(28), b(28, 0.3)), glow = whole * (1 - span(t, b(28, 0.3), b(28, 1.3)));
  g.drawImage(kiln(), 0, 0); const over = sheetOf(); over.drawImage(deep(), 0, 0); dither(g, over.canvas, span(t, b(26, 0.1), b(26, 0.9)), 3);
  stars(g, 170, 41, 0, 39 + 10 * open, t); moon(g, middle, lerp(144, 140, open), lerp(104, 116, open), dim); lamp(lit, middle, 140, 190, '#6b5cff', 0.3 + 0.2 * glow);
  petals(g, 26, 12, t, 0.5);
  // 空格子：从柄头往鞘尾一格格亮出来
  parts.forEach((p, i) => { const k = spring((t - b(26, 0.15) - ((8 - p.x + p.y) / 16) * 0.7 * beat) / 0.14, 2); if (t < b(26, 0.15) + ((8 - p.x + p.y) / 16) * 0.7 * beat) return; const [x, y] = seatOf(p), s = Math.round(20 * k), lit1 = t > placed[i]!; g.fillStyle = lit1 ? 'rgba(18,12,58,0.55)' : 'rgba(18,12,58,0.8)'; g.fillRect(x - s / 2, y - s / 2, s, s); g.fillStyle = lit1 ? 'rgba(169,155,240,0.25)' : 'rgba(169,155,240,0.6)'; g.fillRect(x - s / 2, y - s / 2, s, 1); g.fillRect(x - s / 2, y + s / 2 - 1, s, 1); g.fillRect(x - s / 2, y - s / 2, 1, s); g.fillRect(x + s / 2 - 1, y - s / 2, 1, s); });
  const fox = onTable(t), turning = t > b(27, 2.2);
  const drawPart = (p: Part, i: number) => {
    const at = placed[i]!, since = (t - at) / beat, [sx, sy] = seatOf(p), size = sizeOf(p), pair = i >= 11 && p.size >= 18;
    if (pair && since > -0.55 && since < 0) { // 鞘：尾巴尖上的光甩过去，两片从两边合上来
      const k = easeInQuad(span(since, -0.55, 0)), dir = p.of === 'back' ? 1 : -1, tip = tipOf(fox, (pairOf(p) * 2 + (dir > 0 ? 1 : 0)) % 8), far: P = [sx + dir * 46, sy + dir * 46], q = span(k, 0.0, 0.45), x = lerp(tip[0], far[0], q), y = lerp(tip[1], far[1], q), e = span(k, 0.45, 1);
      const m = compass[(pairOf(p) * 2 + (dir > 0 ? 1 : 0)) % 8]!; lamp(lit, lerp(x, sx, e), lerp(y, sy, e), 26, m.color, 0.6); sprite(g, partSprite(p.sheetRow, t), lerp(x, sx, e), lerp(y, sy, e), size, Math.PI + dir * (1 - e) * 1.2); return;
    }
    if (since < 0) return;
    const pop = Math.exp(-since * 7), nudge = p.nudge ?? [0, 0], px = sx + (nudge[0] * cell) / 18, py = sy + (nudge[1] * cell) / 18;
    g.save(); g.translate(Math.round(px), Math.round(py)); if (p.flip) g.scale(-1, 1); sprite(g, partSprite(p.sheetRow, t), 0, 0, Math.round((size * (1 + 0.3 * pop)) / 2) * 2, p.flip ? -Math.PI : Math.PI); g.restore();
    lamp(lit, px, py, 20 + 26 * pop, i < 4 ? '#fff0c8' : p.ink, 0.14 + 0.6 * pop + 0.35 * glow);
    if (since < 0.4 && (i < 11 || p.of === 'back')) ring(g, px, py, 8 + 20 * easeOutCubic(since * 2.5), 2, i < 4 ? '#ffd46a' : '#a99bf0');
  };
  // 先鞘后刀：鞘包在外头，刀条从中间露着
  parts.forEach((p, i) => { if (i >= 11) drawPart(p, i); }); parts.forEach((p, i) => { if (i < 11) drawPart(p, i); });
  // 四个锭从砧上飞过来，落格当场打成部件
  for (let i = 0; i < 4; i++) { const k = span(t, placed[i]! - 0.8 * beat, placed[i]!), [x, y] = seatOf(parts[i]!); if (t >= placed[i]!) continue; const from: P = [spots[i]!, 246 - i * 2 - 26 * easeOutCubic(span(t, b(26), b(26, 0.5)))], px = lerp(from[0], x, smoothstep01(k)), py = lerp(from[1], y, k) - 40 * Math.sin(Math.PI * k); lamp(lit, px, py, 30, '#bfe6ff', 0.4); sprite(g, ingotSprite(), px, py, 32); }
  show(g, lit, fox, 0.32);
  const names = forgeAtlas(), tag = parts.findIndex((_, i) => i < 4 && t >= placed[i]! && t < placed[i]! + 0.92 * beat);
  if (tag >= 0) { const p = parts[tag]!, w = textWidth(names, p.name) * 2, [x, y] = seatOf(p), left = Math.min(W - w - 10, x + (tag === 0 ? 26 : 58)), ty = tag === 0 ? y + 10 : y - 8, slide = Math.round(8 * (1 - easeOutCubic(span(t, placed[tag]!, placed[tag]! + 0.12)))); g.fillStyle = 'rgba(16,4,38,0.9)'; g.fillRect(left - 5, ty - 4 + slide, w + 8, 23); g.fillStyle = '#5a2fd0'; g.fillRect(left - 5, ty - 4 + slide, w + 8, 1); g.fillRect(left - 5, ty + 18 + slide, w + 8, 1); label(g, names, p.name, left, ty + slide, '#ff7d7d', 2); }
  if (whole > 0 && turning) { const name = '万物终结.无尽星空', w = textWidth(names, name) * 2, x = 470 - w, y = 236 + Math.round(12 * (1 - easeOutCubic(whole))); g.globalAlpha = whole * (1 - span(t, b(28, 1.2), cue.gather)); let cx = x; [...name].forEach((ch, i) => { label(g, names, ch, cx, y, compass[(i + Math.floor(t * 14)) % 8]!.color, 2, true); cx += textWidth(names, ch) * 2; }); g.globalAlpha = 1; }
};

// ── 部件散开、放大；狐狸踩着它们跑上去，踩一件归位一件，刀的骨架就齐了 ──
const place = (p: Part) => 1 - (8 - p.x + p.y) / 16;
const runner = (t: number): FoxLook => {
  const start = onBlade(0.05, -34), look = { view: 'side', coat: cosmos, phase: t * 7, tails: bornTails(66, 0.17) } as const;
  if (t < cue.run) { // 从柄头跳回鞘尾，落地掉头
    const k = span(t, cue.gather - 0.12, cue.gather + 0.62 * beat), [x0, y0] = seatOf(parts[0]!), pose = poseTrack([[0, crouched], [0.18, poses.launch], [0.5, poses.fly], [0.8, poses.tuck], [1, poses.land]], k), rest = span(t, cue.gather + 0.62 * beat, cue.run);
    return { ...look, flip: k < 1, x: lerp(x0, start[0], k), y: lerp(y0 - 33, start[1], k * k) + 4 * Math.sin(Math.PI * k), size: lerp(0.86, 1.1, k), turn: k < 1 ? -lerp(-0.45, 0.5, k) * (k > 0.1 ? 1 : 0) : 0, pose: k < 1 ? pose : mixPose(poses.land, crouched, smoothstep01(rest * 2)), whip: (s) => 0.3 * s * Math.sin(t * 11 - 3 * s) };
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
  const day = smoothstep01(span(t, cue.gather, cue.jump)), hush = 0.8 * smoothstep01(span(t, cue.melt - 0.1, cue.shaped)) * (after < 0 ? 1 : 0); moon(g, middle, 140, 116 + 8 * calm, dim.map((c, i) => blend(blend(c, dusk[i]!, day), night0[i]!, hush))); lamp(lit, middle, 140, 200, '#6b5cff', 0.3 * (1 - hush));
  // 斜贯画面的一道天河，跟刀一个方向，变刀的时候往刀上收
  const r = mulberry32(8); g.globalAlpha = loose; for (let i = 0; i < 1300; i++) { const q = mod(r() + (t - cue.gather) * 0.05 * (0.5 + r()), 1), off = (r() + r() + r() - 1.5) * lerp(64, 30, calm), [x, y] = onBlade(lerp(-0.4, 1.4, q), off), far = Math.abs(off); g.fillStyle = far < 12 ? '#cfd4ff' : far < 28 ? '#7f6cf0' : '#5246bd'; g.fillRect(Math.round(x), Math.round(y), 1, 1); } g.globalAlpha = 1;
  const melt = span(t, cue.melt, cue.shaped), fox = runner(t);
  // 狐狸一跃起，排好的骨架就往它身子里收，化刀之前收干净，不留叠影
  const absorb = smoothstep01(span(t, cue.jump + 0.1 * beat, cue.melt - 0.05 * beat));
  if (absorb < 1) parts.forEach((p, i) => {
    const s = place(p), [x0, y0] = seatOf(p), dir = i % 2 ? 1 : -1, off = ((p.x + p.y - 8) / 2) * 24, home = onBlade(lerp(lerp(0.05, 0.95, s), 0.55, absorb * 0.35), lerp(off * 0.62, -4, absorb)), passed = k > 0 ? smoothstep01(span(s0, s - 0.1, s + 0.03)) : 0, gone = passed ** 2, wild: P = [home[0] + dir * (18 + (i % 4) * 17) + 8 * Math.sin(t * 2.4 + i), home[1] + dir * (30 + (i % 3) * 19) + 7 * Math.cos(t * 2.1 + i * 2)];
    const x = lerp(lerp(x0, wild[0], loose), home[0], gone), y = lerp(lerp(y0, wild[1], loose), home[1], gone), turn = Math.PI + loose * (1 - gone) * dir * (0.9 + 0.5 * Math.sin(t * 1.7 + i)) + loose * (Math.PI / 4 - slope), hit = passed >= 1 ? Math.exp(-(s0 - s - 0.03) * 16) : 0;
    sprite(g, partSprite(p.sheetRow, t), x, y, Math.max(2, Math.round((sizeOf(p) * (1 - 0.7 * absorb)) / 2) * 2), turn); lamp(lit, x, y, 24 + 18 * hit, passed >= 1 ? '#ffe2a0' : p.ink, (0.2 + 0.5 * hit) * (1 - absorb)); if (hit > 0.1 && t < cue.jump && i % 3 === 0) ring(g, x, y, 8 + 26 * (1 - hit), 2, '#ffd98a');
  });
  if (t < cue.melt) show(g, lit, fox, 0.34);
  else if (after < 0) { const color = smoothstep01(span(t, cue.melt + 0.62 * (cue.shaped - cue.melt), cue.blade - 0.03)); lamp(lit, center[0], center[1], 190, '#8f7bff', 0.3 * melt * (1 - 0.7 * color)); paintMelt(g, lit, foxSheet(fox), lerp(melt, smoothstep01(melt), 0.45), color, t); }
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
  else if (t < cue.gather) { crafting(g, lit, t); if (t < b(26, 0.35)) { const down = easeInQuad(span(t, b(25, 3.45), b(26, 0.35))) * 130; bench(g, lit, t, Math.round(down), 0); } }
  else { joining(g, lit, t); crumble(g, lit, t); }
};
