// 肉山身上的肌束怎么走：一束束从山脚的根拧着往上，绕开胸口、孔洞、眼睛、小嘴，收到脖子。画在 血肉/肉身.tsx；触手的根、冰锥、裂纹、雪都按这里的外皮（mountainRadius）落位。
// 走向是一张流线图：把山面摊平（横 = 方位，竖 = 高），flow 的等值线就是肌束的边，障碍物旁边的线自己绕过去，像水流过石头。
// 坐标都是山自己的：turn 是场景方位（度，逆时针，0 = +x），height 离山脚几米。纯模块，镜头文件在 Node 里也读。
import { clamp, clamp01, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { terrainRadius } from './山面.ts';

/** 山身多高（到獠牙冠的坐面） */
export const bodyTall = 159;

// ---------- 底子：把地形的外表面撑圆 ----------
const [turnStep, layerM] = [5, 4], turns = 360 / turnStep, layers = 41;
type Grid = number[][];
const near = (g: Grid, k: number, a: number) => g[clamp(k, 0, layers - 1)]![(a + turns) % turns]!;
const each = (f: (k: number, a: number) => number): Grid => Array.from({ length: layers }, (_, k) => Array.from({ length: turns }, (_, a) => f(k, a)));
/** 先取左右上下一格里最外面的，抹匀两遍，再垫到不比地形矮：地形的麻点不从肌束缝里戳出来 */
const base: Grid = (() => {
  const raw = each((k, a) => terrainRadius(a * turnStep, k * layerM));
  let g = each((k, a) => Math.max(near(raw, k, a), near(raw, k, a - 1), near(raw, k, a + 1), near(raw, k - 1, a), near(raw, k + 1, a)));
  for (let pass = 0; pass < 2; pass++) {
    const from = g;
    g = each((k, a) => 0.25 * near(from, k, a) + 0.125 * (near(from, k, a - 1) + near(from, k, a + 1) + near(from, k - 1, a) + near(from, k + 1, a)) + 0.0625 * (near(from, k - 1, a - 1) + near(from, k - 1, a + 1) + near(from, k + 1, a - 1) + near(from, k + 1, a + 1)));
  }
  return each((k, a) => Math.max(near(g, k, a), near(raw, k, a) + 0.4));
})();
/** 肌束贴着的那层底子离山轴多远；山脚往外撇一点，像扒着地 */
export const skinBase = (turn: number, height: number) => {
  const a = (((turn % 360) + 360) % 360) / turnStep, i = Math.floor(a), l = clamp(height / layerM, 0, layers - 1), k = Math.min(Math.floor(l), layers - 2), f = l - k;
  const row = (r: number) => lerp(near(base, r, i), near(base, r, i + 1), a - i);
  return lerp(row(k), row(k + 1), f) + 4.5 * Math.exp(-Math.max(height, 0) / 7);
};

// ---------- 障碍物 ----------
/** wide、tall 是让开的半宽、半高（米） */
export type Knot = { turn: number; height: number; wide: number; tall: number };
/** 胸口：肋骨罩着的那道长口子。S09 和决战的镜头、獠牙冠的脸都朝这一面 */
export const chest: Knot = { turn: 47, height: 90, wide: 8.6, tall: 25 };
const spot = (turn: number, height: number, size: number) => ({ turn, height, size, wide: size * 1.15, tall: size * 1.15 });
/** 孔洞：平常只透光，S09 里喷孢子 */
export const vents = [spot(13, 116, 5.4), spot(127, 113, 6), spot(4, 50, 5), spot(92, 46, 5)] as const;
/** 小嘴，一口一口嚼 */
export const maws = [spot(28, 40, 4.6), spot(116, 74, 5.2), spot(-34, 72, 5), spot(166, 60, 5.4), spot(208, 84, 5), spot(66, 27, 3.8)] as const;
/** 小眼睛，各看各的 */
export const eyes = [spot(108, 98, 6), spot(-14, 88, 5.4), spot(74, 133, 3.6), spot(22, 136, 3.4), spot(150, 92, 6), spot(186, 116, 4.6), spot(140, 128, 3.8), spot(240, 100, 5.4)] as const;
const knots: readonly Knot[] = [chest, ...vents, ...maws, ...eyes];

// ---------- 流线 ----------
/** 摊平时每弧度算几米：山身中段的半径 */
const mean = 34, around = Math.PI * 2 * mean;
const wrap = (x: number) => x - around * Math.round(x / around);
/** 没有障碍物时：越往上越往回拧，带一点蛇形 */
const plain = (x: number, height: number) => x + 0.3 * height + 2 * Math.sin(height / 15 + 1.6 * Math.sin((2 * x) / mean));
const stones = knots.map((k) => ({ x: rad(k.turn) * mean, height: k.height, wide: k.wide, tall: k.tall, at: plain(rad(k.turn) * mean, k.height) }));
export const flow = (turn: number, height: number) => {
  const x = rad(turn) * mean, v = plain(x, height);
  let bent = v;
  for (const s of stones) {
    const r2 = (wrap(x - s.x) / s.wide) ** 2 + ((height - s.height) / s.tall) ** 2;
    if (r2 < 30) bent -= wrap(v - s.at) * (r2 < 1 ? 1 : 1 / r2 - 1 / 30);
  }
  return bent;
};
/** 离最近的障碍物还有多远：1 在边上，小于 1 在里头 */
export const clearOf = (turn: number, height: number) => {
  const x = rad(turn) * mean;
  let least = Infinity;
  for (const s of stones) least = Math.min(least, (wrap(x - s.x) / s.wide) ** 2 + ((height - s.height) / s.tall) ** 2);
  return Math.sqrt(least);
};

// ---------- 肌束 ----------
export const strandCount = 34;
/** 第 i 束从哪条等值线开始：粗细不匀 */
const edge = (i: number) => (around / strandCount) * (i + 0.34 * (hash2(((i % strandCount) + strandCount) % strandCount, 5, 91) - 0.5) * 2);
export const strandSpan = (i: number) => ({ from: edge(i), to: edge(i + 1) });
/** 一段一段鼓起来又收成筋：0 = 筋，1 = 肚子最鼓的地方 */
export const bellyAt = (i: number, height: number) => Math.sin(Math.PI * (height / (44 + 20 * hash2(i, 6, 91)) + hash2(i, 7, 91))) ** 2;
/** 山脚的根分得开，露出中间真长出来的肉；往上挤到一起 */
export const strandFill = (height: number) => lerp(0.7, 1, smoothstep(4, 46, height));
/** 肌束正中间鼓出来几米 */
export const crestAt = (i: number, turn: number, height: number) => {
  const { from, to } = strandSpan(i), wide = ((to - from) * skinBase(turn, height)) / mean;
  return clamp(0.44 * wide, 1.7, 4.8) * (0.62 + 0.5 * bellyAt(i, height)) * lerp(1, 0.75, smoothstep(136, 156, height));
};
/** 这一点在哪一束上、横着在哪（−1～1，0 是正中间） */
export const strandAt = (turn: number, height: number) => {
  const v = flow(turn, height);
  let i = Math.floor(v / (around / strandCount));
  if (v < edge(i)) i--;
  else if (v >= edge(i + 1)) i++;
  const s = (2 * (v - edge(i))) / (edge(i + 1) - edge(i)) - 1;
  return { i: ((i % strandCount) + strandCount) % strandCount, s };
};
/** 横着看是圆鼓鼓的一根：中间最高，边上沉进沟里 */
export const roundOff = (s: number) => Math.max(0, 1 - s * s) ** 0.6;
/** 山身外皮离山轴多远（米）：肌束算进去 */
export const mountainRadius = (turn: number, height: number) => {
  const { i, s } = strandAt(turn, height), open = clamp01(clearOf(turn, height) - 0.8);
  return skinBase(turn, height) + crestAt(i, turn, height) * roundOff(Math.min(1, Math.abs(s) / strandFill(height))) * open;
};
