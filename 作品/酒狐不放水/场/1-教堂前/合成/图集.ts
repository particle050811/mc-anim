// 2D 那一镜的贴图：把零散的物品、方块贴图拼成一张图集，再把图标拆成一粒粒像素（变形时一粒粒飞）。方块类物品照物品栏的样子画成斜着看的小方块。
// 纯模块：贴图从外面传进来（画面里是 贴图.ts 引进来的资产），Node 也能跑。
import type { Png } from '@engine/model/贴图.ts';
import type { GlyphTable } from '@库/界面/像素字表.ts';

/** 一张图在图集里的位置：左上角、一帧的边长、几帧（竖着排） */
type Sprite = { x: number; y: number; size: number; frames: number };
export type Atlas = { w: number; h: number; px: Uint8Array; sprites: Record<string, Sprite>; sources: Record<string, Png>; glyphs: GlyphTable };
/** 图标上的一粒像素：位置以图标中心为原点、边长为 1；s 一粒占边长几成 */
export type Pixel = { x: number; y: number; s: number; rgb: readonly [number, number, number] };

const sizeOf = (p: Png) => p.w;
const packAtlas = (sources: Record<string, Png>, glyphs: GlyphTable, width = 512): Atlas => {
  const names = Object.keys(sources).sort((a, b) => sources[b]!.h - sources[a]!.h || (a < b ? -1 : 1));
  const sprites: Record<string, Sprite> = {};
  let x = 0, y = 0, rowHeight = 0;
  for (const n of names) {
    const p = sources[n]!;
    if (x + p.w > width) { x = 0; y += rowHeight; rowHeight = 0; }
    sprites[n] = { x, y, size: sizeOf(p), frames: Math.max(1, Math.floor(p.h / p.w)) };
    x += p.w;
    rowHeight = Math.max(rowHeight, p.h);
  }
  const h = y + rowHeight, px = new Uint8Array(width * h * 4);
  for (const n of names) {
    const p = sources[n]!, s = sprites[n]!;
    for (let r = 0; r < p.h; r++) px.set(p.px.subarray(r * p.w * 4, (r + 1) * p.w * 4), ((s.y + r) * width + s.x) * 4);
  }
  return { w: width, h, px, sprites, sources, glyphs };
};

/** 图标拆成像素。结果按「图、帧」存着，每帧问都是同一份 */
const cache = new WeakMap<Atlas, Map<string, readonly Pixel[]>>();
export const pixelsOf = (atlas: Atlas, name: string, frame = 0): readonly Pixel[] => {
  let byKey = cache.get(atlas);
  if (!byKey) cache.set(atlas, (byKey = new Map()));
  const p = atlas.sources[name], s = atlas.sprites[name];
  if (!p || !s) throw new Error(`图集里没有「${name}」`);
  const f = ((Math.floor(frame) % s.frames) + s.frames) % s.frames, key = `${name}#${f}`;
  let list = byKey.get(key);
  if (!list) {
    const out: Pixel[] = [], n = s.size;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = ((f * n + y) * p.w + x) * 4;
        if (p.px[i + 3]! > 100) out.push({ x: (x + 0.5) / n - 0.5, y: (y + 0.5) / n - 0.5, s: 1 / n, rgb: [p.px[i]! / 255, p.px[i + 1]! / 255, p.px[i + 2]! / 255] });
      }
    byKey.set(key, (list = out));
  }
  return list;
};

/** 几层贴图叠成一张（奇点两层各染一色）。会动的按最长那层的帧数循环补齐 */
const stackTinted = (layers: readonly { png: Png; tint?: readonly [number, number, number] }[]): Png => {
  const w = layers[0]!.png.w, frames = Math.max(...layers.map((l) => l.png.h / w)), px = new Uint8Array(w * w * frames * 4);
  for (const { png, tint = [1, 1, 1] } of layers)
    for (let f = 0; f < frames; f++)
      for (let i = 0; i < w * w; i++) {
        const from = ((f % (png.h / w)) * w * w + i) * 4, to = (f * w * w + i) * 4, a = png.px[from + 3]! / 255;
        if (!a) continue;
        for (let k = 0; k < 3; k++) px[to + k] = Math.round(px[to + k]! * (1 - a) + png.px[from + k]! * tint[k]! * a);
        px[to + 3] = Math.round(255 * (a + (px[to + 3]! / 255) * (1 - a)));
      }
  return { w, h: w * frames, px };
};

/** 方块物品在物品栏里的样子：照模型 json 的 display.gui（转 [30, 225, 0]、缩 0.625）正交投影，三个面分明暗 */
const cubeIcon = (top: Png, side: Png, n = 32): Png => {
  const px = new Uint8Array(n * n * 4), rad = Math.PI / 180, [cy, sy, cx, sx] = [Math.cos(225 * rad), Math.sin(225 * rad), Math.cos(30 * rad), Math.sin(30 * rad)];
  // 方块坐标（以中心为原点，x 东、y 上、z 南）→ 图标坐标
  const put = (x: number, y: number, z: number) => {
    const [x1, z1] = [cy * x + sy * z, -sy * x + cy * z], y1 = cx * y - sx * z1;
    return [n / 2 + x1 * 0.625 * n, n / 2 - y1 * 0.625 * n, sx * y + cx * z1] as const;
  };
  // 看得见的是上、东（画面左边）、北（画面右边）三面；明暗照物品栏的灯：上最亮，左边次之
  const faces = [
    { tex: top, k: 1, at: (u: number, v: number) => put(u - 0.5, 0.5, v - 0.5) },
    { tex: side, k: 0.8, at: (u: number, v: number) => put(0.5, 0.5 - v, 0.5 - u) },
    { tex: side, k: 0.6, at: (u: number, v: number) => put(0.5 - u, 0.5 - v, -0.5) },
  ];
  for (const { tex, k, at } of faces) {
    const o = at(0, 0), a = at(1, 0), b = at(0, 1), [ax, ay, bx, by] = [a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1]], det = ax * by - ay * bx;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dx = x + 0.5 - o[0], dy = y + 0.5 - o[1], u = (dx * by - dy * bx) / det, v = (ax * dy - ay * dx) / det;
        if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
        const i = (Math.floor(v * tex.w) * tex.w + Math.floor(u * tex.w)) * 4, j = (y * n + x) * 4;
        for (let c = 0; c < 3; c++) px[j + c] = tex.px[i + c]! * k;
        px[j + 3] = 255;
      }
  }
  return { w: n, h: n, px };
};

/** 大图里切一块出来 */
const cut = (p: Png, x: number, y: number, w: number, h = w): Png => {
  const px = new Uint8Array(w * h * 4);
  for (let r = 0; r < h; r++) px.set(p.px.subarray(((y + r) * p.w + x) * 4, ((y + r) * p.w + x + w) * 4), r * w * 4);
  return { w, h, px };
};
/** 刀图标有两种版面：一整张 128 见方只画无尽拔刀剑，或者好几把刀拼的一大张（无尽拔刀剑在第 256 列、第 640 行） */
const bladeIcon = (sheet: Png) => (sheet.w === 128 ? sheet : cut(sheet, 256, 640, 128));

/** 从 jar 里取的贴图再拼出几样现成没有的：方块物品的小方块、各色奇点、两层叠好的永恒奇点和超级煲、开了花的作物。small 是一张拼好的小图和它的位置表 */
export const buildAtlas = (files: Record<string, Png>, small: Png, table: Record<string, readonly number[]>, blades: Png, glyphs: GlyphTable, ores: readonly { id: string; crop: string; under: string; over: string }[], rgb: (s: string) => readonly [number, number, number]): Atlas => {
  const all: Record<string, Png> = { ...files, blade: bladeIcon(blades) };
  for (const [name, [x, y, size]] of Object.entries(table)) all[name] = cut(small, x!, y!, size!);
  const f = (n: string) => { const p = all[n]; if (!p) throw new Error(`没有贴图「${n}」`); return p; }, out: Record<string, Png> = { ...all };
  for (const n of ['bedrock', 'end_stone', 'obsidian']) out[`${n}_cube`] = cubeIcon(f(n), f(n));
  out.cactus_cube = cubeIcon(f('cactus_top'), f('cactus_side'));
  out.pumpkin_cube = cubeIcon(f('pumpkin_top'), f('pumpkin_side'));
  out.deepslate_cube = cubeIcon(f('deepslate_top'), f('deepslate'));
  out.eternal = stackTinted([{ png: f('eternal_singularity') }, { png: f('eternal_singularity2') }]);
  out.stew = stackTinted([{ png: f('ultimate_stew') }, { png: f('stew_overlay') }]);
  for (const o of ores) {
    out[`singularity_${o.id}`] = stackTinted([{ png: f('singularity'), tint: rgb(o.under) }, { png: f('singularity_overlay'), tint: rgb(o.over) }]);
    out[`crop_${o.id}`] = stackTinted([{ png: f('mystical_resource_crop_7') }, { png: f(`${o.crop}_flower`) }]);
  }
  return packAtlas(out, glyphs);
};
