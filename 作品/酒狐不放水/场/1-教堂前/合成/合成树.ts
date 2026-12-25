// 合成树（纯函数）：03 刀 → 锭 → 催化剂，锻造台 → 无尽块也接到锭上，数量当场翻十倍；04 八样料一起炸开；05 小节点一圈圈往外炸，长满一颗八角星，最外圈一起变绿；09 八样料一样样从转化桌飞来（转化桌.ts），那道角整个亮成自己的颜色，光往正中流；10 整颗星往里一收就是催化剂的图标。
// 红是还没有、绿是有了。坐标是树的坐标（版式.ts），每样东西在哪一格见 星盘.ts，镜头在 镜头.ts。
import { clamp01, lerp, lerpV, smoothstep01 } from '@engine/core/数学.ts';
import { flash, pop, rush, settle, span } from './缓动.ts';
import { hex, white, type Brush, type Rgb } from './笔.ts';
import { cue, litAt } from './时刻.ts';
import { toPage, type View } from './镜头.ts';
import { breathing, paintBranch, paintCount, paintFrame, paintNode, paintSparks, paintWave } from './部件.ts';
import { pixelsOf, type Pixel } from './图集.ts';
import { bladeIngots, catalystsOwed, deepGreen, green, ingotsOwed, rays, red, trunk, type Ray } from './版式.ts';
import { coreCell, mainCell, nodeCell, nodePitch, seatOf, starNodes, type StarNode } from './星盘.ts';

/** 树干的枝一粒多大；树干上那几样的图标一格多大 */
const grain = 4.8, itemCell = 3.6;

// ── 03 树干 ──
const paintTrunk = (g: Brush, u: number) => {
  // 镜头带到催化剂以后，上面这几样整个往上抽走
  const gone = rush(span(u, 3.3, 3.98), 2);
  if (gone >= 1) return;
  g.veil(1 - gone);
  g.push(0, -620 * gone, 1);
  const cell = 6, half = 11 * cell, { blade, ingot } = trunk, line1 = span(u, 2.08, 2.34), line2 = span(u, 2.56, 2.96), bus1 = -359, bus2 = -124;
  const side1 = settle(span(u, 2.3, 2.52), 2), side2 = settle(span(u, 2.86, 3.02), 2);
  if (side1 > 0) for (const [icon, x] of trunk.owned) paintBranch(g, [[0, bus1], [x, bus1], [x, ingot - 40]], grain, 1, deepGreen, 1, 1, 0, side1, 0.5, u * 2);
  if (side2 > 0) for (const [, x] of trunk.missing) paintBranch(g, [[0, bus2], [x, bus2], [x, -40]], grain, 1, breathing(u), 1, 1, 0, side2, 0.6, u * 1.5);
  // 打刀先得有锻造台，锻造台又要四个无尽块：这一路红的绕一圈，也落到锭头上
  const forgeLine = settle(span(u, 2.2, cue.forge), 2), blockLine = span(u, cue.forge, cue.block), oweLine = span(u, cue.block, cue.owed), arm = 10 * itemCell;
  if (forgeLine > 0) paintBranch(g, [[0, bus1], [trunk.forge, bus1], [trunk.forge, ingot - arm]], grain, 1, red, 1, 1.1, 0, forgeLine, 0.7, u * 2);
  if (blockLine > 0) paintBranch(g, [[trunk.forge - arm, ingot], [trunk.block + arm, ingot]], grain, 1, red, 1, 1.1, 0, blockLine, 0.7, u * 2);
  if (oweLine > 0) paintBranch(g, [[trunk.block - arm, ingot], [half, ingot]], grain, 1, red, 1, 1.1, 0, oweLine, 0.7, u * 2);
  if (line1 > 0) paintBranch(g, [[0, blade + half], [0, ingot - half]], grain, 1, red, 1, 1.1, 0, line1, 0.7, u * 2);
  if (line2 > 0) paintBranch(g, [[0, ingot + half], [0, -half]], grain, 1, red, 1, 1.1, 0, line2, 0.7, u * 2);
  for (const [k, from, to] of [[line1, blade + half, ingot - half], [line2, ingot + half, -half]] as const) if (k > 0 && k < 1) { const y = lerp(from, to, k); g.dot(0, y, 14, white, 1, 1.5); g.glow(0, y, 60, red, 0.7); }
  trunk.owned.forEach(([icon, x], i) => { const t = cue.ingot + 0.05 + 0.06 * i, k = pop(span(u, t, t + 0.12), 2); if (k > 0) node(g, icon, x, ingot, itemCell * k, green, '1', 1.05 + 0.5 * flash(u - t, 7)); });
  trunk.missing.forEach(([icon, x, n], i) => { const t = cue.catalyst + 0.05 + 0.07 * i, k = pop(span(u, t, t + 0.12), 2); if (k > 0) node(g, icon, x, 0, itemCell * k, red, String(n), 0.8 + 0.5 * flash(u - t, 7), u * 2.5); });
  for (const [icon, x, t, n, frame] of [['toolforge', trunk.forge, cue.forge, 1, u * 5], ['infinity_block_cube', trunk.block, cue.block, 4, u * 5]] as const) {
    const k = pop(span(u, t - 0.06, t + 0.08), 2.2);
    if (u < t - 0.06) continue;
    node(g, icon, x, ingot, itemCell * k, lerpV(red, white, 0.6 * flash(u - t, 7)), String(n), 1.02 + 0.5 * flash(u - t, 6), frame);
    paintWave(g, x, ingot, u - t, 0.45, 50, 150, 6, red, 0.7);
  }
  for (const [icon, y, t, n] of [['blade', blade, cue.blade, 1], ['infinity_ingot', ingot, cue.ingot, bladeIngots]] as const) {
    const owed = icon === 'blade' ? 0 : flash(u - cue.owed, 7), k = icon === 'blade' ? 1 + 0.22 * flash(u - t, 9) : pop(span(u, t - 0.08, t + 0.06), 2.2) * (1 + 0.2 * owed);
    if (k <= 0 || u < t - 0.08) continue;
    paintFrame(g, 0, y, cell * k, lerpV(red, white, 0.6 * Math.max(owed, flash(u - t, 7))), span(u, t - 0.08, t));
    if (icon !== 'blade' || u >= cue.blade) g.icon(icon, 0, y, 16 * cell * k, 1, 1 + 0.4 * flash(u - t, 6) + 0.5 * owed, icon === 'blade' ? 0 : u * 5);
    paintCount(g, String(icon === 'blade' || u < cue.owed ? Math.max(1, Math.round(n * span(u, t, t + 0.12))) : Math.round(lerp(n, ingotsOwed, settle(span(u, cue.owed, cue.owed + 0.2), 2)))), 8 * cell, y + 8 * cell, 3.6);
    paintWave(g, 0, y, u - t, 0.5, 60, 190, 6, red, 0.7);
    if (icon !== 'blade') paintWave(g, 0, y, u - cue.owed, 0.5, 70, 230, 7, red, 0.9);
  }
  g.pop(); g.pop();
};
/** 一个带框的节点：count 是要几份，tint 是框里染上几成框的颜色 */
const node = (g: Brush, icon: string, x: number, y: number, cell: number, color: Rgb, count: string, gain = 1, frame = 0, tint = 0) => {
  paintFrame(g, x, y, cell, color);
  if (tint > 0) g.box(x - 10 * cell, y - 10 * cell, x + 10 * cell, y + 10 * cell, color, tint);
  g.icon(icon, x, y, 16 * cell, 1, gain, frame);
  if (count) paintCount(g, count, x + 8 * cell, y + 8 * cell, (cell * 2) / 3);
};

// ── 正中那颗催化剂：图标上哪一粒归哪道光，做好哪样亮哪道 ──
const sectorOf = (p: Pixel) => (Math.hypot(p.x, p.y) < 0.12 ? -1 : ((Math.round((Math.atan2(p.x, -p.y) / Math.PI) * 4) % 8) + 8) % 8);
const paintCore = (g: Brush, u: number, x: number, y: number, size: number) => {
  for (const p of pixelsOf(g.atlas, 'infinity_catalyst', 0)) {
    const s = sectorOf(p), r = s < 0 ? undefined : rays[s]!, age = r ? u - litAt[r.id] : 0, on = r ? span(age, 0, 0.1) : span(u, litAt.S, litAt.SE);
    g.pixel(p, x, y, size, 1, lerp(0.34, 1.05, on) + (r && age > 0 ? 0.9 * flash(age, 5) : 0));
  }
};

// ── 04、05、09 八样料和一圈圈的小节点 ──
const litOf = (k: number) => litAt[rays[k]!.id];
/** 小节点几时炸出来：里圈踩第 5 拍，外圈踩第 6 拍，越靠外越晚一点点 */
const openAt = (n: StarNode) => (n.outer ? cue.outer + 0.035 * (n.far - 7) : cue.inner + 0.03 * (n.far - 5)) - 0.05;
/** 那道角亮起来：从主料往角尖扫，最后一道也赶在往里收之前亮完 */
const glowAt = (n: StarNode) => Math.min(litOf(n.side) + 0.026 * (n.far - 4), cue.fold - 0.05);
/** 奇点那道的料下单以后全用掉了：精华松开掉下去，奇点并成了永恒奇点 */
const used = (n: StarNode, u: number) => rays[n.owner]!.id === 'S' && u >= (n.outer ? cue.detach : cue.grid);
/** 八道全亮的那一下再往上提一把，数字收掉；停够五帧才往里收 */
const allLit = (u: number) => span(u, litAt.SE, cue.fold), holdTo = cue.fold + 0.14;
/** 有了的画绿：第 7 拍起是最外圈，从田里回来以后连奇点那道 */
const ready = (n: StarNode, u: number) => (n.outer && u >= cue.ready) || (u > cue.back && used(n, u));
/** 下单的光一圈圈往外扎，两道 */
const orderWave = (u: number, far: number) => [0, 0.2].reduce((s, lag) => { const t = u - cue.start - lag; return s + (t > 0 && t < 0.6 ? Math.exp(-(((far - 1 - 20 * t) / 1.3) ** 2)) : 0); }, 0);

const paintNodes = (g: Brush, u: number) => {
  for (const n of starNodes) {
    const k = settle(span(u, openAt(n), openAt(n) + 0.24), 3), on = u >= glowAt(n), light = orderWave(u, n.far) + (on ? inflow(u, n) : 0) + 0.8 * flash(u - openAt(n) - 0.15, 4);
    if (k <= 0) continue;
    // 往外炸的那一下拖一道光；站稳以后只剩格子缝里短短一截线，接到靠里的那一格，长出来、下单、做好以后才亮
    if (k < 1) g.beam(n.x * k, n.y * k, n.x * (4 / n.far), n.y * (4 / n.far), 22, red, 0.8 * (1 - k), 1, 0, 1.1);
    else g.dot(n.x - Math.sign(n.x) * (Math.abs(n.x) >= Math.abs(n.y) ? 0.5 : 0) * nodePitch, n.y - Math.sign(n.y) * (Math.abs(n.y) >= Math.abs(n.x) ? 0.5 : 0) * nodePitch, 7, lerpV(on ? rays[n.side]!.color : ready(n, u) ? green : breathing(u, n.far * 0.5), white, Math.min(0.8, 0.7 * light)), Math.min(1, 0.4 + light), 1 + 0.5 * light);
  }
  for (const n of starNodes) {
    const t0 = openAt(n), k = span(u, t0, t0 + 0.24);
    if (k <= 0) continue;
    const e = lerp(4 / n.far, 1, settle(k, 3)), x = n.x * e, y = n.y * e, fresh = flash(u - t0 - 0.1, 6) * (k > 0.4 ? 1 : 0), wave = orderWave(u, n.far), ripe = ready(n, u), on = u >= glowAt(n), hit = on ? flash(u - glowAt(n), 13) : 0, color = rays[n.side]!.color;
    const tone = on ? lerpV(color, white, 0.7 * hit) : ripe ? lerpV(green, white, 0.75 * flash(u - cue.ready - 0.02 * (n.far - 7), 4)) : breathing(u, n.far * 0.5), cell = nodeCell * pop(k, 1.6) * (1 + 0.16 * Math.min(1, wave) + 0.14 * hit);
    const flow = on ? inflow(u, n) : 0, back = u > cue.back && !on ? 0.72 : 1;
    paintNode(g, x, y, cell, lerpV(tone, white, Math.min(0.85, 0.8 * wave + 0.6 * fresh + 0.22 * flow)), back, 1 + 0.5 * fresh + 0.5 * wave + 0.25 * flow, on ? 0.5 + 0.3 * hit : 0);
    if (used(n, u) && !on) continue;
    g.icon(n.icon, x, y, 16 * cell, 1, (u > cue.back ? 0.82 : 0.95) + 0.5 * fresh + 0.5 * wave + (ripe ? 0.5 * flash(u - cue.ready, 4) : 0), u * 4);
    if (n.count > 1 && k >= 1 && !on) paintCount(g, n.count >= 1000 ? '1K' : String(n.count), x + 8 * cell, y + 8 * cell, cell * 0.8);
  }
};
/** 做好以后，光一段段往正中流 */
const inflow = (u: number, n: StarNode) => (1 - 0.6 * allLit(u)) * Math.max(0, Math.cos(2 * Math.PI * (n.far / 4.5 + (u - litOf(n.side)) * 2.3))) ** 3;

const starAt = cue.star - 0.03, halo = hex('#4a2f8c'), plate = hex('#23173a');
const paintStar = (g: Brush, u: number) => {
  const age = u - cue.star, working = u >= cue.back, wave = orderWave(u, 3);
  // 星底下垫一层淡光，轮廓从黑底里浮出来；正中九格见方垫一块底，八样料之间的缝看着是一整块
  const lift = smoothstep01(span(u, cue.outer, cue.ready)), core = settle(span(u, cue.star + 0.05, cue.star + 0.3), 2) * (1 - allLit(u)), half = 4.4 * nodePitch;
  if (lift > 0) g.glow(0, 0, 13 * nodePitch, halo, (0.5 + 0.5 * flash(u - cue.ready, 3) + 0.4 * allLit(u)) * lift);
  if (core > 0) g.box(-half, -half, half, half, plate, 0.8 * core);
  if (u >= cue.inner - 0.1) paintNodes(g, u);
  // 八样料从正中一起炸出来，贴着催化剂站成一圈
  rays.forEach((r, i) => {
    const k = span(u, starAt, starAt + 0.2), lit = litAt[r.id], on = u >= lit, hit = on ? flash(u - lit, 5) : 0, [sx, sy] = seatOf(r), e = pop(k, 1.5), x = sx * e, y = sy * e;
    if (k <= 0) return;
    if (k < 1) g.beam(x, y, 0, 0, 60, red, 0.8 * (1 - k), 1, 0.2, 1.1);
    if (hit > 0.02) { g.glow(x, y, 200, r.color, 0.7 * hit); paintWave(g, x, y, u - lit, 0.5, 55, 170, 5, r.color, 0.8); paintSparks(g, x, y, u - lit, 0.55, 18, 150, 7, r.color, i); }
    const cell = mainCell * lerp(0.4, 1, k) * (1 + 0.18 * hit), tone = on ? lerpV(r.color, white, 0.65 * flash(u - lit, 11)) : lerpV(u < cue.star + 0.6 ? red : breathing(u, i * 0.6), white, Math.min(0.8, wave));
    node(g, r.icon, x, y, cell, tone, u < litAt.SE ? String(catalystsOwed) : '', on ? 1.12 + 0.5 * hit : working ? 0.62 : 0.95 + 0.5 * flash(u - starAt, 6) + 0.4 * wave, u * r.fps * 0.426, on ? lerp(0.55, 0.95, allLit(u)) : 0);
    // 做好的那样把光送进正中
    if (on) { const p = span(u, lit, lit + 0.22); if (p < 1) g.beam(lerp(x, 0, rush(p, 1.5)), lerp(y, 0, rush(p, 1.5)), x, y, 46, r.color, 1 - p, 1, 0.2, 1.3); }
  });
  // 正中
  const punch = 1 + 0.26 * flash(age, 8) * (age > 0 ? 1 : 0) + 0.08 * flash(u - cue.start, 8), cell = lerp(6, coreCell, smoothstep01(span(u, 3.4, 4.2))) * punch * (1 + 0.05 * rays.reduce((s, r) => s + flash(u - litAt[r.id], 7), 0));
  if (u >= cue.catalyst - 0.08) {
    const k = pop(span(u, cue.catalyst - 0.08, cue.catalyst + 0.06), 2.2), ready = u >= cue.start && u < 9.6, all = u >= litAt.SE;
    paintFrame(g, 0, 0, cell * k, ready || all ? lerpV(green, white, 0.6 * flash(u - (all ? litAt.SE : cue.start), 5)) : lerpV(red, white, 0.55 * flash(u - cue.catalyst, 7)), 1);
    if (working) paintCore(g, u, 0, 0, 16 * cell); else g.icon('infinity_catalyst', 0, 0, 16 * cell * k, 1, 1 + 0.5 * flash(u - cue.catalyst, 6), (0.5 + 0.5 * Math.sin(u * Math.PI)) * 3);
    if (!all) paintCount(g, String(Math.max(1, Math.round(catalystsOwed * settle(span(u, cue.catalyst, cue.catalyst + 0.36), 2)))), 8 * cell, 8 * cell, 3.6);
    paintWave(g, 0, 0, u - cue.catalyst, 0.5, 60, 200, 6, red, 0.7);
  }
};

// ── 10 收成一颗 ──
const tips: Record<Ray['id'], readonly [number, number]> = { N: [0.5, -7.5], NE: [5.5, -5.5], E: [7.5, 0.5], SE: [5.5, 5.5], S: [-0.5, 7.5], SW: [-5.5, 5.5], W: [-7.5, -0.5], NW: [-5.5, -5.5] };
/** 收成以后图标一格多大（页面像素） */
export const bigCell = 24;
/** 星盘和图标本来就是一个形状：外圈的格子拖着光拧成一团往里卷，越靠里越先到，拧到头正好转回原样，每一格吸到图标上同一道光离它最近的那一粒 */
const paintFold = (g: Brush, u: number, view: View) => {
  const k = rush(span(u, holdTo, cue.one), 2), zoom = view[2], cell = lerp(coreCell * zoom, bigCell, k), pixels = pixelsOf(g.atlas, 'infinity_catalyst', 0), ratio = lerp(zoom, (8 * bigCell) / (10.5 * nodePitch), k), heat = Math.sin(Math.PI * k), [mx, my] = toPage(view, 0, 0);
  /** 离正中第几格的那一格，这一刻缩到几成、比整颗星多拧几度 */
  const curl = (far: number, at: number) => { const late = 0.3 * (far / 14), q = clamp01((at - late) / (1 - 0.3)); return [lerp(1, (8 * bigCell) / (10.5 * nodePitch) / zoom, rush(q, 1.7)), 1.5 * (far / 14) * Math.sin(Math.PI * q) ** 1.2, q] as const; };
  const shrink = (x: number, y: number, wide: number, side: number) => {
    const px = (x * 8) / (10.5 * nodePitch * 16), py = (y * 8) / (10.5 * nodePitch * 16), p = pixels.filter((q) => sectorOf(q) === side).reduce((a, b) => (Math.hypot(b.x - px, b.y - py) < Math.hypot(a.x - px, a.y - py) ? b : a)), far = Math.hypot(x, y) / nodePitch, time = span(u, holdTo, cue.one);
    const spot = (at: number) => {
      const [scale, turn, q] = curl(far, Math.max(0, at)), snap = smoothstep01(span(q, 0.62, 1)), c = Math.cos(turn) * zoom * scale, s = Math.sin(turn) * zoom * scale;
      return [lerp(mx + x * c - y * s, mx + p.x * 16 * bigCell, snap), lerp(my + x * s + y * c, my + p.y * 16 * bigCell, snap), scale, snap] as const;
    };
    const [sx, sy, scale, snap] = spot(time), [tx, ty] = spot(time - 0.16), color = lerpV(rays[side]!.color, white, 0.3 * heat);
    if (time > 0) g.beam(sx, sy, tx, ty, wide * zoom * scale * 0.9, color, 0.55 * heat, 1, 0, 1.1);
    g.dot(sx, sy, lerp(wide * zoom * scale * lerp(1, 1.09, clamp01(k * 6)), bigCell, snap), lerpV(color, p.rgb, snap), 1, 1.05 + 0.4 * k);
  };
  g.glow(mx, my, 13 * nodePitch * ratio, halo, 0.9 * (1 - k));
  for (const n of starNodes) shrink(n.x, n.y, 20 * nodeCell, n.side);
  rays.forEach((r, side) => {
    const [x, y] = seatOf(r);
    shrink(x, y, 22 * mainCell, side);
    if (k < 0.12) g.icon(r.icon, mx + x * zoom, my + y * zoom, 16 * mainCell * zoom, 1 - k / 0.12, 1.12, u * r.fps * 0.426);
  });
  if (k < 0.3) paintFrame(g, mx, my, coreCell * zoom * (1 + 0.5 * k), green, 1 - k / 0.3, 1.12, 0.92);
  for (const p of pixels) g.pixel(p, mx, my, 16 * cell, 1, 1.05 + 0.4 * k);
};
/** 停住的那一拍：不闪白，亮从正中一圈圈往外推，推到光尖以后顺着八道枝的方向接着往外走 */
export const paintOne = (g: Brush, u: number, size = 16 * bigCell, a = 1) => {
  const age = u - cue.one, front = 13 * settle(span(age, 0, 0.8), 1.7), cell = size / 16, calm = 1 - smoothstep01(span(age, 0.5, 1.05));
  g.glow(640, 360, lerp(140, 760, settle(span(age, 0, 0.9), 2)), hex('#b9a4ff'), (0.24 + 0.3 * calm) * a, 1);
  for (const r of rays) {
    const [tx, ty] = tips[r.id], long = 14;
    for (let i = 1; i <= long; i++) { const d = (r.dir[0] && r.dir[1] ? 5.5 : 7.5) + i, on = clamp01((front * 1.7 - d) / 3) * (1 - i / long) ** 1.5; if (on > 0.01) g.dot(640 + (tx + r.dir[0] * i) * cell, 360 + (ty + r.dir[1] * i) * cell, cell, r.color, 0.75 * on * a * (0.35 + 0.65 * calm), 1.1, 0.3); }
  }
  for (const p of pixelsOf(g.atlas, 'infinity_catalyst', 0)) { const d = Math.hypot(p.x, p.y) * 16, near = Math.exp(-(((d - front) / 1.8) ** 2)); g.pixel(p, 640, 360, size, a, 1.02 + 0.85 * near + 0.25 * calm); }
  if (age < 0.95) { const r = lerp(70, 520, settle(age / 0.95, 1.8)); g.ring(640, 360, r, 1 - 14 / r, white, 8, 0.34 * (1 - age / 0.95) ** 1.2 * a, 1.05, 0.5); }
};

/** 04 那一下往外炸的光丝 */
const paintRush = (g: Brush, u: number) => {
  const age = u - cue.star;
  if (age <= 0 || age > 0.9) return;
  const out = settle(age / 0.9, 2.2);
  g.glow(640, 333, 560, red, 0.34 * flash(age, 3.2));
  for (let i = 0; i < 88; i++) {
    const a = i * 2.39996, r0 = 150 + ((i * 97) % 300) + 330 * out, long = 30 + ((i * 53) % 110), c = Math.cos(a) * 1.35, s = Math.sin(a);
    for (let t = 0; t < long; t += 9) g.dot(640 + c * (r0 + t), 333 + s * (r0 + t), 3, hex('#ff8a94'), 0.65 * (t / long) * (1 - out) ** 0.8);
  }
  paintWave(g, 640, 333, age, 0.7, 70, 620, 10, red, 0.7);
};
export const paintTree = (g: Brush, u: number, view: View) => {
  if (u >= cue.one) { paintOne(g, u); return; }
  if (u >= holdTo) { paintFold(g, u, view); return; }
  paintRush(g, u);
  g.push(640, 360, view[2], view[0], view[1]);
  paintTrunk(g, u);
  paintStar(g, u);
  g.pop();
};
