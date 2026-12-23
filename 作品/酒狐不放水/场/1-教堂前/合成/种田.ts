// 2D 那一镜的前半（纯函数）：三维世界被上下两块板压成一条线，线就是 2D 世界的地平线；催化剂图标砸进土里，八道光芒散成八样种子，白心升起来成太阳；
// 下雨、发芽、开花、出彩虹，花变成精华飞上彩虹，彩虹的色带一格格翻成材料，成了绕着太阳转的一圈圈。u 是拍，压扁那一下是 0。
import { clamp01, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { hex, mixRgb, white, type Brush, type Rgb } from './笔.ts';
import { flash, pop, rush, settle, span, thud } from './缓动.ts';
import { flowPixels } from './像素流.ts';
import { pixelsOf, type Pixel } from './图集.ts';
import { center, horizon, ores } from './版式.ts';

/** 下单界面上那颗图标在哪、多大：从这里接过来 */
export type IconSpot = { x: number; y: number; size: number };
/** 世界压到只剩 [top, bottom] 这一条：先吃着劲慢慢压，最后一下砸到底 */
export const pressed = (u: number) => {
  const slow = smoothstep01(span(u, -0.88, -0.24)), slam = rush(span(u, -0.3, 0), 3), shake = u > -0.88 && u < -0.1 ? 3 * Math.sin(u * 190) * slow : 0;
  return { top: lerp(118 * slow, horizon, slam) + shake, bottom: lerp(720 - 46 * slow, horizon, slam) + shake };
};
/** 正中那个圆（太阳、黑洞）的高度：先在地平线上，种完地升到画面正中 */
export const heartY = (u: number) => lerp(horizon, center[1], smoothstep01(span(u, 3.35, 4)));

const block = 160, cropSize = 192;
const columnX = (i: number) => 80 + block * i;
const skyStops: readonly Rgb[] = [hex('#1f8fb3'), hex('#4fc0cf'), hex('#96e3cd'), hex('#dcf6c4'), hex('#fff4bf')];
const along = (stops: readonly Rgb[], k: number) => { const x = clamp01(k) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)); return mixRgb(stops[i]!, stops[i + 1]!, x - i); };

const rand = mulberry32(20261223);
const clouds = Array.from({ length: 7 }, (_, i) => ({ x: i * 210 - 60 + rand() * 80, y: 46 + rand() * 170, w: 5 + Math.floor(rand() * 6), v: 10 + rand() * 16 }));
const hill = (x: number, seed: number, rough: number) => 0.5 + 0.26 * Math.sin(x * 0.0061 + seed) + 0.16 * Math.sin(x * 0.0173 + seed * 2.3) + rough * 0.08 * Math.sin(x * 0.061 + seed * 5);
const drops = Array.from({ length: 190 }, () => ({ x: rand() * 1400 - 40, at: rand(), layer: Math.floor(rand() * 3) }));
const crumbs = Array.from({ length: 128 }, (_, i) => ({ x: i * 10 + 5, jump: 40 + rand() * 230, drift: (rand() - 0.5) * 120, c: ['#3a1018', '#7a2a30', '#ff9a3c', '#e7a7c0', '#6b6b6b', '#b266ff', '#ffd9b0', '#2a0c14'][Math.floor(rand() * 8)]! }));

// ── 天、远山、云 ──
const paintSky = (g: Brush, u: number, dy: number) => {
  const band = 20;
  for (let y = -10; y < horizon / band; y++) g.box(0, y * band + dy, 1280, (y + 1) * band + dy + 0.5, along(skyStops, y / (horizon / band)));
  for (const c of clouds) {
    const x = ((c.x + c.v * u + 1500) % 1500) - 110, cell = 16;
    const look = { a: 0.82 };
    g.box(x, c.y + dy, x + c.w * cell, c.y + cell + dy, white, look);
    g.box(x + cell * 1.5, c.y - cell + dy, x + (c.w - 1.5) * cell, c.y + dy, white, look);
    g.box(x - cell, c.y + cell + dy, x + (c.w + 1) * cell, c.y + 1.5 * cell + dy, hex('#cfeef0'), look);
  }
};
const paintHills = (g: Brush, u: number, base: number, sink: number) => {
  for (const [k, color, tall, seed, from] of [[0, '#9fdca6', 130, 1.3, 0.06], [1, '#5fbf80', 92, 4.1, 0.16], [2, '#37945f', 58, 7.7, 0.26]] as const)
    for (let i = 0; i < 80; i++) {
      const x = i * 16, up = pop(span(u, from + Math.abs(x - 640) / 5200, from + 0.34 + Math.abs(x - 640) / 5200), 2.4), h = Math.round((tall * hill(x + u * (3 + k * 3), seed, k)) / 8) * 8 * up;
      if (h > 0) g.box(x, base - h + sink, x + 16.5, base + sink, hex(color));
    }
};

// ── 被压扁的那个世界又一样样立起来，像翻开立体书：教堂和樱花树都成了纸片 ──
const petal = [hex('#f7bfd6'), hex('#ee9fc4'), hex('#fbd9e6')] as const, wallPink = hex('#eebfc8'), wallShade = hex('#d79cae'), roofPink = hex('#b97a98'), trunk = hex('#7a5560');
const trees = [[70, 190, 0.16], [196, 128, 0.24], [312, 156, 0.2], [420, 96, 0.32], [856, 104, 0.3], [1226, 176, 0.18], [1140, 118, 0.28]] as const;
const paintTree = (g: Brush, x: number, y: number, size: number, up: number) => {
  const c = size / 18;
  g.box(x - c, y - 9 * c * up, x + c, y, trunk);
  for (const [i, [bx, by, r]] of ([[-4.4, -9.4, 4], [4.6, -9.8, 4.2], [0, -12.4, 5], [-1.6, -14.6, 3], [2.6, -8, 2.6]] as const).entries()) g.disc(x + bx * c, y + by * c * up, r * c * Math.min(1, up), petal[i % 3]!, c);
};
/** 粉色教堂的正面：两座塔、尖顶一级级收上去，中间一扇圆窗 */
const paintChurch = (g: Brush, x: number, y: number, c: number, up: number) => {
  const block = (x0: number, y0: number, x1: number, y1: number, color: Rgb) => g.box(x + x0 * c, y - y1 * c * up, x + x1 * c, y - y0 * c * up, color);
  block(-9, 0, 9, 13, wallPink);
  for (let i = 0; i < 5; i++) block(-8 + 1.7 * i, 13 + 1.4 * i, 8 - 1.7 * i, 14.5 + 1.4 * i, i % 2 ? roofPink : wallShade);
  for (const side of [-1, 1]) {
    block(side * 11 - 3, 0, side * 11 + 3, 20, side < 0 ? wallPink : wallShade);
    for (let i = 0; i < 6; i++) block(side * 11 - 3 + 0.5 * i, 20 + 1.6 * i, side * 11 + 3 - 0.5 * i, 21.7 + 1.6 * i, roofPink);
    block(side * 11 - 0.8, 11, side * 11 + 0.8, 16, hex('#ffe9a8'));
    block(side * 11 - 0.8, 3, side * 11 + 0.8, 7, hex('#8a5a78'));
  }
  g.disc(x, y - 9.6 * c * up, 2.6 * c * Math.min(1, up), hex('#ffe9a8'), c * 0.8);
  block(-1.8, 0, 1.8, 5, hex('#8a5a78'));
};
const paintPopups = (g: Brush, u: number, base: number, sink: number) => {
  const up = (from: number) => pop(span(u, from, from + 0.32), 2.4);
  if (up(0.12) > 0) paintChurch(g, 1010, base + sink, 7.4, up(0.12));
  for (const [x, size, from] of trees) if (up(from) > 0) paintTree(g, x + 3 * Math.sin(u * 3 + x), base + sink, size, up(from));
};
// ── 后面几排庄稼（麦子、胡萝卜、马铃薯、甜菜，超级煲里要的），中间空着让太阳露出来 ──
const terraces = [{ y: 34, size: 44, gap: 236, crop: ['wheat_stage7', 'beetroots_stage3'] }, { y: 20, size: 64, gap: 196, crop: ['potatoes_stage3', 'wheat_stage7'] }, { y: 6, size: 92, gap: 168, crop: ['carrots_stage3', 'beetroots_stage3'] }] as const;
const paintTerraces = (g: Brush, u: number, base: number, sink: number) => {
  terraces.forEach((t, r) => {
    const y = base - t.y + sink, up = pop(span(u, 0.4 + r * 0.1, 0.75 + r * 0.1), 1.6);
    if (up <= 0) return;
    for (const side of [-1, 1]) {
      const near = 640 + side * t.gap, far = side < 0 ? 0 : 1280, dim = mixRgb(hex('#7a5a3a'), hex('#4a3020'), r / 2);
      g.box(Math.min(near, far), y - 6 * up, Math.max(near, far), y + 40, dim);
      g.box(Math.min(near, far), y - 12 * up, Math.max(near, far), y - 4 * up, mixRgb(hex('#5fae5a'), hex('#3b8a45'), r / 2));
      for (let x = near + side * t.size * 0.5, i = 0; x > -t.size && x < 1280 + t.size; x += side * t.size, i++) {
        const grow = pop(span(u, 1.95 + r * 0.06 + i * 0.03, 2.4 + r * 0.06 + i * 0.03), 2.2), h = t.size * grow;
        if (grow > 0) g.icon(t.crop[i % 5 < 3 ? 0 : 1]!, x, y - 5 - h / 2, t.size, { sy: grow, rot: 0.05 * Math.sin(u * 5 + i), tint: mixRgb([0.72, 0.86, 0.8], white, r / 2) });
      }
    }
  });
};

// ── 太阳 ──
export const sunRadius = (u: number) => 146 * pop(span(u, 1, 1.75), 2.2) * (1 + 0.05 * thud(u - 2) + 0.05 * thud(u - 3) + 0.06 * thud(u - 4) + 0.06 * thud(u - 5));
const paintSun = (g: Brush, u: number, y: number) => {
  const r = sunRadius(u);
  if (r <= 0) return;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + u * 0.16, long = i % 2 ? 620 : 900;
    g.beam(640 + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, 640 + Math.cos(a) * long, y + Math.sin(a) * long, i % 2 ? 70 : 130, hex('#fff2a8'), 0.24, 1, 0);
  }
  g.glow(640, y, r * 3.1, hex('#ffe9a0'), 0.6);
  g.disc(640, y, r + 26, hex('#ffe27a'), 13);
  g.disc(640, y, r, hex('#fffbe6'), 13, { gain: 1.25 });
};

// ── 彩虹 → 一圈圈材料 ──
/** 彩虹一条色带多宽；一圈分几格，每格翻过来是一件材料 */
const bandWidth = 34, perRing = 52;
/** 从正右边起、逆时针为正的角度：精华从哪儿碰上自己那条色带 */
const touchAngle = (ore: number) => Math.PI * (0.86 - (0.72 * ore) / 7);
const touchAt = (ore: number) => 3.56 + 0.028 * Math.abs(ore - 3.5);
/** 第 k 圈（0 在最里）的半径：先是等宽的彩虹，翻成材料以后越往外越大，像往漏斗里看；flow 往里流了几圈 */
export const ringRadius = (k: number, u: number) => { const e = smoothstep01(span(u, 3.75, 4.2)); return lerp(200 + bandWidth * (k + 0.5), 178 * 1.158 ** (k - ringFlow(u)), e); };
export const ringFlow = (u: number) => 3.4 * rush(span(u, 3.95, 5.35), 1.7);
/** 每一圈转到哪了：一圈往左一圈往右，越转越快 */
export const ringTurn = (k: number, u: number) => { const x = Math.max(0, u - 3.8); return (k % 2 ? -1 : 1) * (0.14 * x + 0.2 * x * x + 0.02 * x ** 4); };
export const ringSize = (r: number) => r * 0.142;
export { perRing };
const paintRings = (g: Brush, u: number, y: number) => {
  for (let k = 0; k < 8; k++) {
    const ore = 7 - k, o = ores[ore]!, r = ringRadius(k, u) * (1 + 0.035 * thud(u - 4 - k * 0.02)), color = hex(o.glow), a0 = touchAngle(ore), turn = ringTurn(k, u), long = ((2 * Math.PI * (r + bandWidth / 2)) / perRing) * 1.02;
    for (let i = 0; i < perRing; i++) {
      const a = ((i + 0.5) / perRing) * Math.PI * 2, half = a <= Math.PI, sweep = 2.28 + (1 - a / Math.PI) * 0.5 + k * 0.012, shown = half ? pop(span(u, sweep, sweep + 0.16), 2.6) : 0;
      const gap = Math.abs(((a - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI), t0 = touchAt(ore) + gap * 0.105, flip = span(u, t0, t0 + 0.09), x = 640 + Math.cos(a + turn) * r, py = y - Math.sin(a + turn) * r;
      if (flip < 0.5) {
        if (shown > 0) g.quad(x, py, Math.sin(a) * long * (1 - 2 * flip), Math.cos(a) * long * (1 - 2 * flip), -Math.cos(a) * bandWidth * shown, Math.sin(a) * bandWidth * shown, 1, 0, 0, 0, 0, 0, color, { a: 0.88 });
      } else g.icon(o.item, x, py, Math.max(38, ringSize(r)) * pop(2 * flip - 1, 2.4), { gain: 1 + 0.9 * (1 - span(u, t0, t0 + 0.4)) });
    }
  }
};

// ── 地里：耕地、机器、作物 ──
const dropAt = (i: number) => 3.46 + 0.05 * Math.abs(i - 3.5);
/** 第 i 格地掉下去多远：收完了整排往下塌 */
const sinkOf = (i: number, u: number) => { const x = Math.max(0, u - dropAt(i)); return 2700 * x * x; };
/** 第 i 样种子几时落地 */
export const landAt = (i: number) => 1.34 + 0.045 * Math.abs(i - 3.5);
const paintGround = (g: Brush, u: number, base: number) => {
  for (let i = 0; i < 8; i++) {
    const x = columnX(i), sink = sinkOf(i, u), y = base + sink, flip = span(u, landAt(i), landAt(i) + 0.26), tilt = sink * 0.0004 * (i < 4 ? -1 : 1);
    if (y > 760) continue;
    const wide = Math.abs(1 - 2 * flip), thump = 7 * thud(u - 1 - Math.abs(i - 3.5) * 0.03, 3, 6);
    if (flip > 0 && flip < 1) g.box(x - 80, y + 2, x + 80, y + 200, hex('#1b1410'));
    if (flip < 0.5) for (let c = 0; c < 2; c++) for (let r = 0; r < 3; r++) g.icon('dirt', x + (c - 0.5) * 80 * wide, y + 40 + r * 80 + thump, 81, { sx: wide, tint: mixRgb(white, [0.5, 0.45, 0.45], r / 2) });
    else {
      g.icon('farmland_moist', x, y + 15, 160.5, { sx: wide, sy: 30 / 160, rot: tilt });
      g.icon('insolator', x, y + 30 + 80, 160.5, { sx: wide, frame: u * 9 + i * 3, rot: tilt });
      g.box(x - 80 * wide, y, x + 80 * wide, y + 4, hex('#8a5a34'));
    }
    g.box(x - 80 * wide, y + 189, x + 80 * wide, y + 260, hex('#1b1410'));
  }
};
const flowerY = (list: readonly Pixel[]) => list.reduce((s, p) => s + p.y, 0) / list.length;
const pickAt = (i: number) => 3.1 + 0.02 * Math.abs(i - 3.5);
const paintCrops = (g: Brush, u: number, base: number) => {
  for (let i = 0; i < 8; i++) {
    const o = ores[i]!, d = Math.abs(i - 3.5), x = columnX(i), y = base + sinkOf(i, u);
    if (u < landAt(i) || y > 960) continue;
    // 种子落地，弹一下，往土里一沉
    const seed = u - landAt(i);
    if (seed < 0.5) g.icon(`${o.id}_seeds`, x, y - 26 + 44 * smoothstep01(span(seed, 0.2, 0.46)), 78, { sy: 1 + 0.3 * thud(seed, 3, 7), sx: 1 - 0.2 * thud(seed, 3, 7) });
    // 一拍长八截，每长一截都弹一下
    const start = 1.98 + d * 0.03, f = span(u, start, 2.66 + d * 0.012);
    if (u < start) continue;
    const stage = Math.min(7, Math.floor(settle(f, 1.5) * 8)), stepAge = (() => { for (let s = u; s > start; s -= 0.02) if (Math.min(7, Math.floor(settle(span(s, start, 2.66 + d * 0.012), 1.5) * 8)) !== stage) return u - s; return u - start; })();
    const stretch = 1 + 0.34 * thud(stepAge, 3.2, 9), sway = 0.035 * Math.sin(u * 4.4 + i * 1.3);
    g.icon(`mystical_resource_crop_${stage}`, x + sway * 60, y - (cropSize * stretch) / 2, cropSize, { sy: stretch, sx: 2 - stretch, rot: sway });
    // 开花，摘走
    const list = pixelsOf(g.atlas, `${o.id}_flower`), bloom = pop(span(u, 2.64 + d * 0.025, 2.84 + d * 0.025), 3), fy = y - cropSize / 2 + flowerY(list) * cropSize;
    if (u < pickAt(i) && bloom > 0) g.icon(`${o.id}_flower`, x + sway * 60, y - cropSize / 2 + (1 - bloom) * flowerY(list) * cropSize, cropSize * bloom, { gain: 1 + 1.2 * flash(u - 3.0, 5) });
    const burst = u - 2.98;
    if (burst > 0 && burst < 0.5) for (let n = 0; n < 9; n++) {
      const a = -Math.PI / 2 + ((n - 4) / 4) * 1.9, reach = 110 * settle(burst / 0.5);
      g.px(x + Math.cos(a) * reach, fy + Math.sin(a) * reach + 90 * burst * burst, 11 * (1 - burst / 0.5), hex(o.glow), { gain: 1.3 });
    }
  }
};
/** 花 → 精华 → 飞上彩虹里自己那条色带 */
const paintEssence = (g: Brush, u: number, base: number, heart: number) => {
  for (let i = 0; i < 8; i++) {
    const o = ores[i]!, t0 = pickAt(i), hit = touchAt(i), x = columnX(i);
    if (u < t0 || u >= hit) continue;
    const flower = pixelsOf(g.atlas, `${o.id}_flower`), essence = pixelsOf(g.atlas, `${o.id}_essence`), k = span(u, t0, t0 + 0.2), fly = rush(span(u, t0 + 0.12, hit), 1.7);
    const y0 = base - cropSize / 2, up = { x, y: base - 186, size: 108 }, a = touchAngle(i), r = ringRadius(7 - i, u), end = { x: 640 + Math.cos(a) * r, y: heart - Math.sin(a) * r };
    const px = lerp(up.x, end.x, fly), py = lerp(up.y, end.y, fly) - 90 * Math.sin(Math.PI * fly), size = lerp(108, 48, fly);
    for (let n = 1; n < 7; n++) { const f = rush(span(u - n * 0.018, t0 + 0.12, hit), 1.7); if (f > 0) g.icon(`${o.id}_essence`, lerp(up.x, end.x, f), lerp(up.y, end.y, f) - 90 * Math.sin(Math.PI * f), lerp(108, 48, f) * (1 - n * 0.09), { a: 0.32 * (1 - n / 7), flat: 0.7, tint: hex(o.glow), add: 0.6 }); }
    g.glow(px, py, size * 1.3, hex(o.glow), 0.5);
    if (k < 1) flowPixels(g, flower, essence, { x, y: y0, size: cropSize }, { x: px, y: py, size }, k, { swirl: 1.4, burst: 0.5, gain: 1.1 });
    else g.icon(`${o.id}_essence`, px, py, size, { rot: fly * 1.6 });
  }
};

// ── 雨 ──
const paintRain = (g: Brush, u: number, base: number) => {
  for (const d of drops) {
    const speed = [2.1, 2.7, 3.4][d.layer]!, w = [2, 3, 4][d.layer]!, len = [22, 34, 48][d.layer]!, x = d.x, turn = Math.floor(u * speed + d.at), born = (turn - d.at) / speed;
    if (born < 0.12 || born > 2.25) continue;
    const y = -60 + (u * speed + d.at - turn) * (base + 60);
    g.box(x, y, x + w, y + len, hex('#e9fbff'), { a: [0.35, 0.5, 0.7][d.layer] });
    const splash = u * speed + d.at - turn;
    if (splash < 0.12 && born > 0.3) for (const s of [-1, 1]) g.px(x + s * (6 + 90 * splash), base - 4 - 70 * splash + 480 * splash * splash, 5, hex('#dff6ff'), { a: 0.8 });
  }
};

// ── 催化剂图标：从界面里跳出来，砸进土里 ──
/** 图标的八道光芒各归哪样种子：红、橙、黄、绿、青、蓝、紫、粉（粉的那道给铁） */
const rayOf = (p: Pixel) => (Math.hypot(p.x, p.y) < 0.17 ? -1 : [5, 4, 3, 2, 1, 0, 7, 6][((Math.round(Math.atan2(p.y, p.x) / (Math.PI / 4)) % 8) + 8) % 8]!);
export const starFrame = (u: number) => { const f = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 7, 6, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1]; return f[((Math.floor(u * 8.5) % 30) + 30) % 30]!; };
const seedIcon = (u: number, from: IconSpot): IconSpot & { rot: number; sy: number } => {
  const out = smoothstep01(span(u, -0.86, -0.2)), lift = smoothstep01(span(u, 0.12, 0.58)), dive = rush(span(u, 0.6, 1), 2.6);
  const size = lerp(lerp(from.size * (1 + 1.1 * pop(span(u, -1, -0.86), 3)), 150, out) * (1 + 0.32 * thud(u, 2.5, 5)), 176, lift);
  return { x: lerp(from.x, 640, out), y: lerp(lerp(lerp(from.y, 244, out), 158, lift), horizon - 12, dive) + 5 * Math.sin(u * 7) * (1 - dive), size, rot: Math.PI * 0.5 * smoothstep01(span(u, 0.06, 0.7)), sy: 1 + 0.4 * dive - 0.16 * smoothstep01(span(u, 0.42, 0.6)) * (1 - dive) };
};
const paintSeedIcon = (g: Brush, u: number, from: IconSpot, base: number) => {
  if (u < 1) {
    const s = seedIcon(u, from), lit = span(u, -1, -0.7);
    ores.forEach((o, i) => { const a = [225, 180, 135, 90, 45, 0, 315, 270][i]! * (Math.PI / 180) + s.rot, long = s.size * (0.9 + 0.5 * lit * (1 + 0.4 * Math.sin(u * 9 + i))); g.beam(s.x, s.y, s.x + Math.cos(a) * long, s.y + Math.sin(a) * long, s.size * 0.2, hex(o.glow), 0.75 * lit, 1, 0); });
    g.glow(s.x, s.y, s.size * 1.5, white, 0.5 * lit);
    for (let n = 1; n < 6 && u > 0.62; n++) { const p = seedIcon(u - n * 0.016, from); g.icon('infinity_catalyst', p.x, p.y, p.size, { rot: p.rot, sy: p.sy, a: 0.22 * (1 - n / 6), add: 1 }); }
    g.icon('infinity_catalyst', s.x, s.y, s.size, { rot: s.rot, sy: s.sy, sx: 2 - s.sy, frame: starFrame(u), gain: 1.1 });
    return;
  }
  const age = u - 1;
  if (age < 0.6) {
    g.glow(640, base - 10, 520 * settle(age * 3), white, 0.9 * flash(age, 7));
    g.ring(640, base, 820 * settle(age / 0.6), 0.93, hex('#fffbe0'), 12, { a: 0.8 * (1 - age / 0.6), add: 1 });
  }
  for (const p of pixelsOf(g.atlas, 'infinity_catalyst')) {
    const ray = rayOf(p);
    if (ray < 0) continue;
    const t1 = landAt(ray), k = span(u, 1, t1);
    if (k >= 1) continue;
    const x0 = 640 - p.y * 176, y0 = base - 12 + p.x * 176, x1 = columnX(ray) + p.x * 60, y1 = base - 26 + p.y * 60, high = 150 + 50 * Math.abs(ray - 3.5);
    for (let n = 0; n < 4; n++) { const e = clamp01(k - n * 0.05); g.px(lerp(x0, x1, e), lerp(y0, y1, e) - 4 * high * e * (1 - e), 11 - n * 2, mixRgb([p.r, p.g, p.b], hex(ores[ray]!.glow), e), { a: 1 - n * 0.26, gain: 1.2 }); }
  }
};

/** 压扁世界的那两块板，画在三维画面上面；中间没压完的那一条是空的，露出底下的三维画面 */
export const paintPress = (g: Brush, u: number, from: IconSpot) => {
  const { top, bottom } = pressed(u);
  paintSky(g, u, top - horizon);
  for (let i = 0; i < 7; i++) g.box(0, top + i * 7, 1280, top + (i + 1) * 7, hex('#05020a'), { a: 0.5 * (1 - i / 7) * (u < 0 ? 1 : 0) });
  g.box(0, top - 7, 1280, top, white, { a: 0.9, gain: 1.4 });
  paintGround(g, u, bottom);
  g.box(0, bottom - 1, 1280, bottom + 5, hex('#ffe7c0'), { gain: 1.3 });
  paintSeedIcon(g, u, from, horizon);
};
/** 压成一条线以后，一直到彩虹翻成一圈圈材料 */
export const paintFarm = (g: Brush, u: number, from: IconSpot) => {
  const heart = heartY(u), base = heart, sink = 900 * rush(span(u, 3.45, 4.2), 2);
  paintSky(g, u, 0);
  g.box(0, horizon - 1, 1280, 720, hex('#fff4bf'));
  paintHills(g, u, base, sink);
  paintPopups(g, u, base, sink);
  paintTerraces(g, u, base, sink);
  // 太阳的光从正中漫出来，把天和山都盖成金的
  const flood = rush(span(u, 3.3, 3.98), 1.7);
  if (flood > 0) { g.disc(640, heart, 170 + 720 * flood, hex('#ffc04a'), 20); g.disc(640, heart, 170 + 470 * flood, hex('#ffd467'), 20); g.disc(640, heart, 170 + 230 * flood, hex('#ffe58c'), 20); }
  paintSun(g, u, heart);
  paintRings(g, u, heart);
  paintCrops(g, u, base);
  paintGround(g, u, base);
  // 被压扁的三维世界剩下的那条线：碎屑跳起来，落回去成了土
  const age = u;
  if (age < 0.9) for (const c of crumbs) {
    const k = clamp01(age / 0.7), x = c.x + c.drift * k, y = base - 5 - 4 * c.jump * k * (1 - k);
    g.px(x, y, 11 - 4 * k, mixRgb(hex(c.c), hex('#7a5232'), k), { gain: 1 + 1.5 * flash(age, 7) });
  }
  if (age < 0.7) { g.box(0, base - 9 * flash(age, 5), 1280, base + 7 * flash(age, 5), white, { gain: 2, a: flash(age, 4) }); g.beam(-200, base, 1480, base, 260, hex('#fff3d0'), 0.9 * flash(age, 5), 1, 1); }
  paintEssence(g, u, base, heart);
  paintRain(g, u, base);
  paintSeedIcon(g, u, from, base);
};
