// 整屏亮度：成片缩到 160×90 逐帧过一遍（67 秒的 4K 约 10 秒），找整屏闪、数一秒里明暗来回几次、认硬切。verify flash、preview shots、film 收尾共用。
// 起因：用户 12-22 嫌黑白冲击帧伤眼、转场大半是一闪白光，当时是人翻帧数出来的。局部几帧的跳变是另一回事，看 verify flicker。
// 白闪、黑闪：整屏平均亮度（带 gamma 的 0～1）里不到 0.35 秒宽、比两边高出（低出）0.2 以上的尖。换到更亮或更暗的镜头只有一边，慢慢亮起来又暗下去的没有尖，都不算。
// 一秒来回几次：WCAG 2.3.1 的一般闪光——相对亮度一升一降各 10% 以上、暗的那头低于 0.8 算一次，四分之一画面一秒超过 3 次就过线（面积照 ITU-R BT.1702 按整个画面算）。
//   按 32×18 块数，细雪、火星在块里平均掉，不算闪。饱和红的闪光没单独查。
// 硬切：和前一帧的差又大、又比前后几帧突出（PySceneDetect AdaptiveDetector 的认法和门槛）。叠化、甩镜这种软的认不出，用时间轴里的镜头、事件补。
import { config } from '../环境/配置.ts';
import { lowPriority } from '../环境/子进程.ts';
import { readStream } from './帧流.ts';

const scanWidth = 160;
const scanHeight = 90;
const blockCols = 32;
const blockRows = 18;
const blockSide = scanWidth / blockCols;

export type LumaScan = {
  fps: number;
  /** 每帧整屏平均亮度，0～1 */
  mean: number[];
  /** 每帧和前一帧的差：RGB 逐像素绝对差的平均，0～1；第 0 帧是 0 */
  change: number[];
  /** 四分之一以上的画面一秒里一起闪了几次，取最密的那一秒；frame 是那一秒的最后一帧 */
  flashRate: { perSec: number; frame: number };
};

/** sRGB 0～255 → 线性 0～1（WCAG 相对亮度用） */
const linear = Float64Array.from({ length: 256 }, (_, v) => (v <= 0.04045 * 255 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
const flashStep = 0.1;
const flashDarkBelow = 0.8;
const flashArea = 0.25;
const flashTogetherSec = 0.1;

/** 数整屏一秒里闪几次：四分之一以上的块差不多同时（0.1 秒内）变亮算一次升，变暗同理，一升一降是一次。各块各变各的（镜头扫过花纹）不算 */
class FlashCounter {
  private readonly extreme = new Float64Array(blockCols * blockRows);
  private readonly direction = new Int8Array(blockCols * blockRows);
  /** 最近 0.1 秒每帧有几块变亮、变暗 */
  private readonly recent: { up: number; down: number }[] = [];
  private readonly turns: number[] = [];
  private lastTurn = 0;
  private frame = 0;
  private readonly fps: number;
  best = { perSec: 0, frame: 0 };

  constructor(fps: number) {
    this.fps = fps;
  }

  add(luminance: Float64Array) {
    const turned = { up: 0, down: 0 };
    for (let b = 0; b < luminance.length; b++) {
      const now = luminance[b]!, last = this.extreme[b]!, dir = this.direction[b]!;
      if (this.frame === 0 || (dir > 0 && now > last) || (dir < 0 && now < last)) this.extreme[b] = now;
      else if (Math.abs(now - last) >= flashStep && Math.min(now, last) < flashDarkBelow) {
        this.direction[b] = now > last ? 1 : -1;
        this.extreme[b] = now;
        turned[now > last ? 'up' : 'down']++;
      }
    }
    this.recent.push(turned);
    if (this.recent.length > Math.round(flashTogetherSec * this.fps)) this.recent.shift();
    // 抖镜头时一半块变亮、一半变暗：相抵以后还有四分之一才是整屏一起变
    const net = this.recent.reduce((n, r) => n + r.up - r.down, 0) / luminance.length;
    const turn = Math.abs(net) >= flashArea && Math.sign(net) !== this.lastTurn ? Math.sign(net) : 0;
    if (turn) {
      this.lastTurn = turn;
      this.turns.push(this.frame);
      while (this.frame - this.turns[0]! >= this.fps) this.turns.shift();
      const perSec = Math.floor(this.turns.length / 2);
      if (perSec > this.best.perSec) this.best = { perSec, frame: this.frame };
    }
    this.frame++;
  }
}

/** 逐帧喂 160×90 的 rgb24 */
export const scanFrames = async (frames: AsyncIterable<Buffer> | Iterable<Buffer>, fps: number): Promise<LumaScan> => {
  const mean: number[] = [], change: number[] = [];
  const counter = new FlashCounter(fps);
  const pixels = scanWidth * scanHeight;
  const luminance = new Float64Array(blockCols * blockRows);
  let previous: Buffer | null = null;
  for await (const rgb of frames) {
    luminance.fill(0);
    let luma = 0, difference = 0;
    for (let y = 0, i = 0; y < scanHeight; y++) {
      const row = Math.floor(y / blockSide) * blockCols;
      for (let x = 0; x < scanWidth; x++, i += 3) {
        const r = rgb[i]!, g = rgb[i + 1]!, b = rgb[i + 2]!;
        luma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
        luminance[row + Math.floor(x / blockSide)]! += 0.2126 * linear[r]! + 0.7152 * linear[g]! + 0.0722 * linear[b]!;
        if (previous) difference += Math.abs(r - previous[i]!) + Math.abs(g - previous[i + 1]!) + Math.abs(b - previous[i + 2]!);
      }
    }
    for (let b = 0; b < luminance.length; b++) luminance[b]! /= blockSide * blockSide;
    counter.add(luminance);
    mean.push(luma / pixels / 255);
    change.push(difference / pixels / 3 / 255);
    previous = Buffer.from(rgb);
  }
  return { fps, mean, change, flashRate: counter.best };
};

/** 扫一条视频。proxy 给了就在同一遍解码里另存一份小片（逐镜连拍从它取图，不用再解一遍 4K） */
export const scanFilm = (file: string, fps: number, proxy?: { file: string; width: number }): Promise<LumaScan> => {
  const scan = `scale=${scanWidth}:${scanHeight}:flags=area,format=rgb24`;
  const outputs = proxy
    ? ['-filter_complex', `[0:v:0]split[a][b];[a]${scan}[scan];[b]scale=${proxy.width}:-2:flags=area[small]`, '-map', '[small]', '-fps_mode', 'passthrough', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '14', '-g', '30', '-y', proxy.file, '-map', '[scan]']
    : ['-map', '0:v:0', '-vf', scan];
  return scanFrames(readStream(lowPriority([config('ffmpeg'), '-v', 'error', '-nostdin', '-i', file, ...outputs, '-fps_mode', 'passthrough', '-f', 'rawvideo', 'pipe:1']), scanWidth * scanHeight * 3), fps);
};

export type Flash = { frame: number; kind: '白' | '黑'; level: number; before: number; after: number; frames: number };
const flashWidthSec = 0.35;
const flashHeight = 0.2;

/** 削掉不到 2×half+1 帧宽的亮尖（sign 1），或填平这么窄的暗坑（sign -1）。片头片尾外面当成一直是头一帧、末一帧，从黑里亮起来不算暗坑 */
const flatten = (values: readonly number[], half: number, sign: 1 | -1): number[] => {
  const pad = 2 * half;
  const lowest = (xs: readonly number[], s: number) => xs.map((_, i) => s * Math.min(...xs.slice(Math.max(0, i - half), i + half + 1).map((v) => s * v)));
  const padded = [...Array<number>(pad).fill(values[0] ?? 0), ...values, ...Array<number>(pad).fill(values.at(-1) ?? 0)];
  return lowest(lowest(padded, sign), -sign).slice(pad, pad + values.length);
};

/** 白闪、黑闪，按时间排；frame 是最亮（最暗）那一帧，before、after 是两边回落到的亮度，frames 是差够了的连着几帧 */
export const findFlashes = ({ mean, fps }: Pick<LumaScan, 'mean' | 'fps'>): Flash[] => {
  const half = Math.floor((flashWidthSec * fps) / 2);
  const flashes: Flash[] = [];
  // 黑闪在削掉白闪的底上找：两处白闪之间的正常画面不算暗坑
  const base = flatten(mean, half, 1);
  for (const [kind, sign, signal, floor] of [['白', 1, mean, base], ['黑', -1, base, flatten(base, half, -1)]] as const) {
    for (let i = 0; i < mean.length; i++) {
      const height = (k: number) => sign * (signal[k]! - floor[k]!);
      if (height(i) < flashHeight) continue;
      let peak = i, end = i;
      for (; end < mean.length && height(end) >= flashHeight; end++) if (height(end) > height(peak)) peak = end;
      const side = (from: number, to: number) => sign * Math.min(...mean.slice(Math.max(0, from), to).map((v) => sign * v));
      flashes.push({ frame: peak, kind, level: mean[peak]!, before: side(peak - 2 * half, peak + 1), after: side(peak, peak + 2 * half + 1), frames: end - i });
      i = end;
    }
  }
  return flashes.sort((a, b) => a.frame - b.frame);
};

const cutChange = 15 / 255;
const cutRatio = 3;
const cutNeighbours = 2;
const minShotSec = 0.25;

/** 硬切的第一帧（新镜头的头一帧）；挨得比 0.25 秒近的只留差最大的 */
export const findCuts = ({ change, fps }: Pick<LumaScan, 'change' | 'fps'>): number[] => {
  const cuts: number[] = [];
  for (let i = 1; i < change.length; i++) {
    let sum = 0, n = 0;
    for (let k = -cutNeighbours; k <= cutNeighbours; k++) {
      const v = change[i + k];
      if (k && i + k > 0 && v !== undefined) (sum += v), n++;
    }
    if (change[i]! < cutChange || (n && change[i]! < cutRatio * (sum / n))) continue;
    const last = cuts.at(-1);
    if (last === undefined || i - last >= minShotSec * fps) cuts.push(i);
    else if (change[i]! > change[last]!) cuts[cuts.length - 1] = i;
  }
  return cuts;
};
