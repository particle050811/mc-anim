// 拔刀剑锻造台的界面：左边一排排拔刀剑，中间十八格排成刀和鞘交叉的样子，右边「组件」一件件往下滚。界面零件切图在 库/界面/匠魂工具台.ts，版面数在 版面.ts。
// 分两张画布：界面一张；四个锭、落下来的部件、火星和闪光另一张铺满画面，界面淡掉以后部件还留在原来的地方，好接到三维里。
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill } from 'remotion';
import { clamp01, easeInCubic, easeInOutCubic, easeOutCubic, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { drawArrow, drawButtonRack, drawRepairIcon, drawResultSlot, drawSidePane, drawSlot, drawStation, hexChannels, legibleOnDark, pngCanvas, stationWidth } from '@库/界面/匠魂工具台.ts';
import { makePixelFont } from '@库/界面/像素字表.ts';
import glyphs from 'asset:字体/锻刀/像素字';
import iconsPng from 'asset:贴图/锻刀/界面/icons';
import panelPng from 'asset:贴图/锻刀/界面/panel';
import stationPng from 'asset:贴图/锻刀/界面/toolstation';
import { ingotRow } from '../交料.ts';
import { bladeDone, detachAt, ingotFlight, openAt, pickAt, placeAt, resultAt } from './时刻.ts';
import { bladeIcon, bladeIcons, ingotSprite, partSprite } from './部件图.ts';
import { parts, type Part } from './部件表.ts';
import { arrowAt, cellCenter, cellCorner, gui, partSize, resultAtCell, toScreen } from './版面.ts';

type Ctx = CanvasRenderingContext2D;
export const forgeFont = makePixelFont(glyphs, '字体/锻刀/像素字');
/** 界面画布上一个界面像素几个点：4K 下正好一比一 */
const dots = 8;
const toolName = '万物终结.无尽星空';

/** 刚过去的那几下合起来的劲：界面跟着一沉，后面的炉火跟着一亮 */
export const strikeAtTable = (t: number) => {
  let sum = 0;
  placeAt.forEach((at, i) => { if (t >= at) sum += Math.exp(-(t - at) * 20) * (parts[i]!.ingot === undefined ? 0.6 : 1.1); });
  return Math.min(1.6, sum);
};

// ── 界面 ──
type Row = { part: Part; count: number; at: number };
const rowsAt = (t: number) => {
  const rows: Row[] = [];
  parts.forEach((part, i) => {
    const at = placeAt[i]!;
    if (t < at) return;
    const same = rows.find((r) => r.part.name === part.name);
    if (same) { same.count++; same.at = at; } else rows.push({ part, count: 1, at });
  });
  return rows;
};
const rowPitch = 22.5, shownRows = 7;
/** 头一回出现的材料才占新的一行 */
const newRowAt = parts.flatMap((p, i) => (parts.findIndex((q) => q.name === p.name) === i ? [placeAt[i]!] : []));
const scrollAt = (t: number) => newRowAt.slice(shownRows).reduce((n, at) => n + smoothstep(at - 0.05, at + 0.01, t), 0);

const drawTable = (ctx: Ctx, t: number) => {
  const station = png(stationPng), icons = png(iconsPng), chosen = t >= pickAt;
  ctx.setTransform(dots, 0, 0, dots, 0, 0);
  ctx.clearRect(0, 0, gui.width, gui.height);
  ctx.imageSmoothingEnabled = false;
  const text = (value: string, x: number, y: number, color: string, shadow = true, size: number = dots) => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    forgeFont.draw(ctx, value, { x: Math.round(x * dots), y: Math.round(y * dots) }, 0, 0, color, size, { shadow });
    ctx.restore();
    return (forgeFont.textWidth(value) * size) / dots;
  };
  // 左：修复加三十三把拔刀剑，末格就是要打的这把
  const last = bladeIcons, near = t >= pickAt - 0.2;
  drawButtonRack(ctx, station, icons, { x: 2, y: 9, count: bladeIcons + 1, columns: 5 },
    (i) => (i === last ? (chosen ? 'selected' : near ? 'hover' : 'idle') : i === 0 && !chosen ? 'selected' : 'idle'),
    (i) => (i === 0 ? drawRepairIcon(ctx, icons) : ctx.drawImage(pngCanvas(bladeIcon(i - 1)), 1, 1, 16, 16)));
  const click = t - pickAt;
  if (click > -0.02 && click < 0.4) {
    const r = lerp(0, 5, easeOutCubic(click / 0.4));
    ctx.globalAlpha = 1 - clamp01(click / 0.4);
    ctx.strokeStyle = '#eafcff';
    ctx.strokeRect(2 + (last % 5) * 22 - r, 9 + Math.floor(last / 5) * 22 - r, 18 + 2 * r, 18 + 2 * r);
    ctx.globalAlpha = 1;
  }
  // 中：台身、标题、格子、箭头、成品格
  ctx.save();
  ctx.translate(gui.rack, 0);
  drawStation(ctx, station, gui.height);
  text('拔刀剑锻造台', gui.rack + 8, 7, '#404040', false);
  const name = chosen ? toolName : '修复&强化';
  text(name, gui.rack + stationWidth - 8 - forgeFont.textWidth(name), 7, '#404040', false);
  ctx.restore();
  if (chosen) {
    // 匠魂在格子后面垫一张放大的成品图，再盖一层八成多的底色
    const pop = easeOutCubic((t - pickAt) / 0.2);
    ctx.save();
    ctx.globalAlpha = 0.13 * pop;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(pngCanvas(bladeIcon(bladeIcons - 1)), gui.rack + 14, 29, 148, 148);
    ctx.restore();
    parts.forEach((p, i) => {
      // 格子沿着斜线一个个冒出来：刀从柄头往刀尖，鞘从鞘口往鞘尾
      const k = easeOutCubic((t - pickAt - 0.013 * (i % 9)) / 0.1), c = cellCorner(p);
      if (k <= 0) return;
      ctx.save();
      ctx.translate(c.x + 9, c.y + 9);
      ctx.scale(k, k);
      drawSlot(ctx, station, -9, -9);
      const glow = p.ingot !== undefined && t < placeAt[i]! ? 0.16 + 0.1 * Math.sin(t * 9 + i) : t >= placeAt[i]! ? 0.75 * Math.exp(-(t - placeAt[i]!) * 9) : 0;
      if (glow > 0.01) { ctx.globalAlpha = glow; ctx.fillStyle = p.ingot !== undefined ? '#ffffff' : legibleOnDark(p.ink); ctx.fillRect(-8, -8, 16, 16); }
      ctx.restore();
    });
  }
  // 箭头那块底图带台身的灰底，压在淡淡的成品图上会露出一个方块
  ctx.globalCompositeOperation = 'darken';
  drawArrow(ctx, station, arrowAt.x, arrowAt.y);
  ctx.globalCompositeOperation = 'source-over';
  drawResultSlot(ctx, station, resultAtCell.x, resultAtCell.y);
  // 右：组件
  const pane = gui.rack + stationWidth + 2, width = gui.width - pane, rows = rowsAt(t), scroll = scrollAt(t);
  drawSidePane(ctx, png(panelPng), pane, width);
  const head = chosen ? '组件' : '修复&强化', headX = pane + (width - forgeFont.textWidth(head)) / 2;
  text(head, headX, 9, '#f0f0f0');
  ctx.fillStyle = '#e5e5e5';
  ctx.fillRect(headX, 18, forgeFont.textWidth(head) - 0.5, 0.5);
  if (chosen) {
    const mark = `${String(rows.reduce((n, r) => n + r.count, 0)).padStart(2, '0')}/18`;
    text(mark, pane + width - 10 - forgeFont.textWidth(mark) * 0.75, 10, '#b6b6b6', true, 6);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(pane + 5, 24, width - 13, rowPitch * shownRows + 0.2);
  ctx.clip();
  rows.forEach(({ part, count, at }, i) => {
    const y = 24.5 + Math.floor((i - scroll) * rowPitch * dots) / dots;
    if (y < 0 || y > 184) return;
    const fresh = Math.exp(-(t - at) * 7), slide = Math.round((1 - easeOutCubic((t - at) / 0.09)) * 9 * dots) / dots, ink = legibleOnDark(part.ink);
    ctx.save();
    ctx.globalAlpha = 0.26 * fresh;
    ctx.fillStyle = ink;
    ctx.fillRect(pane + 6, y, width - 15, 21);
    ctx.globalAlpha = 1;
    const size = 15 + 2.5 * fresh;
    ctx.translate(pane + 16 + slide, y + 10.2);
    if (part.flip) ctx.scale(-1, 1);
    ctx.drawImage(pngCanvas(partSprite(part.sheetRow, t)), -size / 2, -size / 2, size, size);
    ctx.restore();
    const x0 = pane + 27 + slide;
    text(part.name, x0, y + 1.3, ink);
    const times = `×${count}`;
    text(times, pane + width - 12 - forgeFont.textWidth(times) * (count > 1 ? 7 / 8 : 6 / 8), y + 2.1, count > 1 ? ink : '#e5e5e5', true, count > 1 ? 7 : 6);
    const line = part.traits.map(([v]) => v).join(' · '), n = forgeFont.textWidth(line), small = n * 0.875 > width - 38 ? Math.min(6, Math.floor(((width - 38) * dots) / n)) : 7;
    let x = x0;
    part.traits.forEach(([value, color], j) => {
      if (j) x += text(' · ', x, y + 11.7, '#888888', true, small);
      x += text(value, x, y + 11.7, legibleOnDark(color), true, small);
    });
    ctx.fillStyle = '#414141';
    ctx.fillRect(pane + 26, y + 20.7, width - 38, 0.25);
  });
  ctx.restore();
  if (rows.length > shownRows) {
    const handle = Math.floor((156 * shownRows) / (shownRows + scroll));
    ctx.fillStyle = '#141414';
    ctx.fillRect(pane + width - 8, 24, 2, 156);
    ctx.fillStyle = '#9c9c9c';
    ctx.fillRect(pane + width - 8, 24 + 156 - handle, 2, handle);
  }
};

// ── 锭、部件、火星 ──
type Look = { angle?: number; flip?: boolean; alpha?: number; white?: number };
const drawSprite = (ctx: Ctx, tex: Png, x: number, y: number, size: number, { angle = 0, flip = false, alpha = 1, white = 0 }: Look = {}) => {
  if (alpha <= 0.003 || size <= 0.2) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (flip) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = alpha;
  ctx.drawImage(pngCanvas(tex), -size / 2, -size / 2, size, size);
  if (white > 0.01) {
    ctx.filter = 'brightness(0) invert(1)';
    ctx.globalAlpha = alpha * Math.min(1, white);
    ctx.drawImage(pngCanvas(tex), -size / 2, -size / 2, size, size);
  }
  ctx.restore();
};
const css = ([r, g, b]: readonly number[], a: number) => `rgba(${Math.round(r!)},${Math.round(g!)},${Math.round(b!)},${a})`;
/** 一团软光，加色 */
const glow = (ctx: Ctx, x: number, y: number, r: number, color: readonly number[], a: number) => {
  if (a <= 0.004 || r <= 0.5) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(color, a));
  g.addColorStop(0.28, css(color, a * 0.42));
  g.addColorStop(1, css(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
};
/** 一下落格：亮点、圆圈、往外迸的火星 */
const drawImpact = (ctx: Ctx, x: number, y: number, age: number, color: readonly number[], power: number, seed: number) => {
  if (age < 0 || age > 0.62) return;
  const hot = color.map((c) => c + (255 - c) * 0.7);
  glow(ctx, x, y, 86 * power, color, 0.85 * Math.exp(-age * 11));
  glow(ctx, x, y, 30 * power, hot, 1 * Math.exp(-age * 24));
  const ring = easeOutCubic(age / 0.26);
  if (age < 0.26) {
    ctx.strokeStyle = css(hot, 0.75 * (1 - age / 0.26));
    ctx.lineWidth = 3.4 * (1 - ring) + 0.4;
    ctx.beginPath();
    ctx.arc(x, y, lerp(12, 62, ring) * power, 0, Math.PI * 2);
    ctx.stroke();
  }
  const rand = mulberry32(seed);
  for (let i = 0; i < Math.round(18 * power); i++) {
    const a = rand() * Math.PI * 2, speed = (110 + 380 * rand() ** 1.6) * power, life = 0.2 + 0.4 * rand(), w = 0.9 + 1.7 * rand();
    if (age > life) continue;
    const at = (s: number): readonly [number, number] => { const d = (speed * (1 - Math.exp(-5.5 * s))) / 5.5; return [x + Math.cos(a) * d, y + Math.sin(a) * d + 260 * s * s]; };
    const [x1, y1] = at(age), [x0, y0] = at(Math.max(0, age - 0.022));
    ctx.strokeStyle = css(i % 3 ? color.map((c) => c + (255 - c) * 0.35) : hot, (1 - age / life) * 0.95);
    ctx.lineWidth = w * (1 - 0.6 * (age / life));
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
};
const inkOf = (p: Part) => (p.ingot !== undefined ? [255, 236, 250] : hexChannels(legibleOnDark(p.ink)));
const drop = 0.085;

const ingotAt = (i: number, t: number) => {
  const { from, to } = ingotFlight[i]!, cell = toScreen(cellCenter(parts.find((p) => p.ingot === i)!)), k = easeInOutCubic((t - from) / (to - from)), start = { x: ingotRow.x[i]!, y: ingotRow.y + 5 * Math.sin((t - ingotFlight[0]!.from) * 5 + i) * smoothstep(0, 0.35, t - openAt + 0.426) };
  // 先往上一提再往格子里砸
  return { x: lerp(start.x, cell.x, k), y: lerp(start.y, cell.y, k) - 120 * Math.sin(Math.PI * clamp01(k)) * (1 - k * 0.5), size: lerp(ingotRow.size, 16 * gui.scale, k), k };
};

const drawParts = (ctx: Ctx, t: number) => {
  ctx.setTransform(3, 0, 0, 3, 0, 0);
  ctx.clearRect(0, 0, 1280, 720);
  // 换成三维以前，余下的火星、光、成品格里那把刀都收干净
  const last = placeAt.length - 1, left = clamp01((detachAt - t) / 0.08);
  parts.forEach((p, i) => {
    const at = placeAt[i]!, c = toScreen(cellCenter(p)), size = partSize(p);
    if (t < at - drop) return;
    const k = clamp01((t - at + drop) / drop), age = t - at, tex = partSprite(p.sheetRow, t);
    if (age < 0) {
      // 锭那几格不用另外飞东西进来，锭自己被砸成部件
      if (p.ingot === undefined) drawSprite(ctx, tex, c.x, c.y - 46 * (1 - easeInCubic(k)), size * lerp(2.5, 1, easeInCubic(k)), { flip: p.flip, alpha: k, angle: 0.5 * (1 - k), white: 0.35 });
      return;
    }
    const spring = 1 + 0.32 * Math.exp(-age * 17) * Math.cos(age * 42);
    // 齐了以后一道亮从一头扫到另一头
    const sweepAt = p.of === 'blade' ? bladeDone : placeAt[last]!, along = p.of === 'blade' ? i / 8 : (i - 9) / 8, sweep = Math.exp(-((((t - sweepAt - 0.03) / 0.2 - along) * 5) ** 2));
    drawSprite(ctx, tex, c.x, c.y, size * spring * (1 + 0.16 * sweep), { flip: p.flip, white: Math.max(1.3 * Math.exp(-age * 21), t > sweepAt ? 0.9 * sweep : 0, 0.95 * Math.exp(-Math.abs(t - resultAt) * 16)) });
  });
  for (let i = 0; i < 4; i++) {
    const part = parts.findIndex((p) => p.ingot === i), at = placeAt[part]!;
    if (t >= at) continue;
    const q = ingotAt(i, t), landed = t - ingotFlight[i]!.to;
    drawSprite(ctx, ingotSprite(t), q.x, q.y, q.size * (1 + 0.3 * Math.exp(-Math.max(0, landed) * 18) * (landed >= 0 ? Math.cos(landed * 40) : 0)), { white: landed >= 0 ? 0.9 * Math.exp(-landed * 16) : 0 });
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = left;
  for (let i = 0; i < 4; i++) {
    const { from, to } = ingotFlight[i]!, cell = toScreen(cellCenter(parts.find((p) => p.ingot === i)!));
    if (t > from && t < to + 0.12) for (let j = 1; j <= 14; j++) { const s = t - j * 0.007; if (s > from && s < to) { const q = ingotAt(i, s); glow(ctx, q.x, q.y, q.size * 0.62, [190, 226, 255], 0.13 * (1 - j / 15)); } }
    drawImpact(ctx, cell.x, cell.y, t - to, [205, 232, 255], 0.8, 40 + i);
  }
  parts.forEach((p, i) => { const c = toScreen(cellCenter(p)); drawImpact(ctx, c.x, c.y, t - placeAt[i]!, inkOf(p), p.ingot !== undefined ? 1.25 : 0.9, 100 + i); });
  const done = t - resultAt;
  const q = toScreen({ x: resultAtCell.x + 13, y: resultAtCell.y + 13 });
  drawImpact(ctx, q.x, q.y, done, [150, 220, 255], 1.7, 300);
  ctx.globalCompositeOperation = 'source-over';
  if (done >= 0) drawSprite(ctx, bladeIcon(bladeIcons - 1), q.x, q.y, 18 * gui.scale * (1 + 0.7 * Math.exp(-done * 15)), { alpha: left, white: Math.exp(-done * 14) });
};

/** 界面从弹开到退掉有多实 */
export const tableShown = (t: number) => clamp01((t - openAt) / 0.07) * (1 - smoothstep(resultAt + 0.07, detachAt - 0.01, t));
export const ForgeTable: React.FC<{ t: number }> = ({ t }) => {
  const table = useRef<HTMLCanvasElement>(null), effects = useRef<HTMLCanvasElement>(null), shown = tableShown(t);
  useLayoutEffect(() => {
    if (shown > 0) drawTable(table.current!.getContext('2d')!, t);
    drawParts(effects.current!.getContext('2d')!, t);
  }, [t, shown]);
  const open = t - openAt, hit = strikeAtTable(t), scale = (1 - 0.09 * Math.exp(-Math.max(0, open) * 26)) * (1 + 0.007 * hit);
  return (
    <AbsoluteFill>
      <canvas ref={table} width={gui.width * dots} height={gui.height * dots} style={{ position: 'absolute', left: '50%', top: '50%', width: gui.width * gui.scale, height: gui.height * gui.scale, opacity: shown, transform: `translate(-50%,-50%) translateY(${2.6 * hit}px) scale(${scale})`, imageRendering: 'pixelated' }} />
      <canvas ref={effects} width={3840} height={2160} style={{ position: 'absolute', inset: 0, width: 1280, height: 720 }} />
    </AbsoluteFill>
  );
};
