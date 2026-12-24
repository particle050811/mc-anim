// 狐火：替她跑单的那只小狐狸（《小狐丸》那位来搭把手打刀的狐）。侧面跑跳、正面蹲坐两种画法，尾巴一条一条单独给颜色和角度。
// 先画成曲线再切成像素（像素.ts 的 harden）。坐标以身子正中为原点，朝右，y 往下，单位就是一粒像素乘 size。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { harden, sheetOf, type C2, type P } from './像素.ts';

export type Coat = { base: string; light: string; dark: string; cream: string; sock: string; edge: string; eye: string };
/** 狐火橙：和酒狐的头发一个色系 */
export const flame: Coat = { base: '#f5872b', light: '#ffc05a', dark: '#c14a23', cream: '#fff0cf', sock: '#4a1c30', edge: '#2a0d2c', eye: '#5b1330' };
/** 吃下催化剂以后：皮毛换成夜空，边上还是狐火 */
export const cosmos: Coat = { base: '#3a2f9c', light: '#7f6cf0', dark: '#1d1658', cream: '#d9f4ff', sock: '#120b36', edge: '#ffb14e', eye: '#ffe9a8' };
export type Tail = { angle: number; long: number; wide: number; tip: string; curl?: number; wave?: number; /** 刚长出来那一下整条都是料的颜色 */ hot?: boolean };

const smooth = (g: C2, pts: readonly P[]) => { const n = pts.length, mid = (i: number): P => { const a = pts[i % n]!, b = pts[(i + 1) % n]!; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }; g.beginPath(); g.moveTo(...mid(0)); for (let i = 1; i <= n; i++) g.quadraticCurveTo(...pts[i % n]!, ...mid(i)); g.closePath(); };
const sharp = (g: C2, pts: readonly P[]) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); };
const limb = (g: C2, pts: readonly P[], wide: readonly number[], color: string, sock: string) => {
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i]!, pts[i + 1]!], n = 14;
    for (let j = 0; j <= n; j++) { const k = j / n, along = (i + k) / (pts.length - 1); g.fillStyle = along > 0.6 ? sock : color; g.beginPath(); g.arc(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(wide[i]!, wide[i + 1]!, k), 0, 7); g.fill(); }
  }
};
/** 尾巴的中线，根到尖 27 个点 */
const tailLine = (root: P, tail: Tail, phase: number, whip: (s: number) => number): P[] => { const n = 26, mid: P[] = [], { curl = 0.9, wave = 0.22 } = tail; let [x, y] = root; for (let i = 0; i <= n; i++) { const s = i / n, a = tail.angle + curl * s * s + wave * Math.sin(phase - s * 4.2) * s + whip(s); mid.push([x, y]); x += (Math.cos(a) * tail.long) / n; y += (Math.sin(a) * tail.long) / n; } return mid; };
/** 一条尾巴：根细、过了一半最粗、尖收成火苗；尖上三成是料的颜色 */
export const paintTail = (g: C2, root: P, tail: Tail, fur: Coat, phase = 0, whip: (s: number) => number = () => 0) => {
  const coat = tail.hot ? { ...fur, base: tail.tip, light: '#fff6dc', dark: tail.tip } : fur;
  const n = 26, mid = tailLine(root, tail, phase, whip);
  const w = (s: number) => tail.wide * (s < 0.62 ? 0.2 + 0.8 * Math.sin((s / 0.62) * Math.PI * 0.5) ** 1.3 : Math.max(0, 1 - ((s - 0.62) / 0.38) ** 1.7));
  const side = (from: number, k: (s: number) => number): P[] => mid.flatMap((p, i): P[] => { const s = i / n; if (s < from) return []; const a = mid[Math.max(0, i - 1)]!, b = mid[Math.min(n, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = k(s); return [[p[0] - ((b[1] - a[1]) / l) * q, p[1] + ((b[0] - a[0]) / l) * q]]; });
  const strip = (from: number, up: (s: number) => number, low: (s: number) => number, color: string) => { sharp(g, [...side(from, up), ...side(from, low).reverse()]); g.fillStyle = color; g.fill(); };
  strip(0.1, (s) => w(s) + 1.1, (s) => -w(s) - 1.1, fur.dark === cosmos.dark ? fur.dark : fur.sock);
  strip(0, w, (s) => -w(s), coat.base);
  strip(0.08, w, (s) => w(s) * 0.35, coat.dark);
  strip(0.12, (s) => -w(s) * 0.45, (s) => -w(s) * 0.85, coat.light);
  strip(0.6, w, (s) => -w(s), tail.tip);
  // 尖上那截颜色往根上咬几口，像毛
  for (const k of [-0.62, 0, 0.62]) { const i = Math.round(0.62 * n), q = mid[i]!, r = mid[Math.round((k === 0 ? 0.4 : 0.48) * n)]!, a = mid[i - 1]!, l = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, nx = -(q[1] - a[1]) / l, ny = (q[0] - a[0]) / l, ww = w(0.62); sharp(g, [[q[0] + nx * ww * (k - 0.36), q[1] + ny * ww * (k - 0.36)], [r[0] + nx * ww * k, r[1] + ny * ww * k], [q[0] + nx * ww * (k + 0.36), q[1] + ny * ww * (k + 0.36)]]); g.fillStyle = tail.tip; g.fill(); }
  return mid;
};

// ── 骨架：髋、肩、背拱多高，四只脚各踩在哪；腿自己反解。坐标以身子正中为原点，站着时脚底在 y = floorY ──
export const floorY = 29;
export type Paws = { hn: P; hf: P; fn: P; ff: P };
export type Pose = { hip: P; sh: P; arch: number; paws: Paws; /** 脚腕往后折几成（离地收着的时候） */ fold: readonly [hn: number, hf: number, fn: number, ff: number]; /** 头比平常往前、往下伸多少，低头几弧度 */ head: readonly [x: number, y: number, turn: number]; /** 耳朵往后贴几弧度，嘴张几弧度 */ ear: number; jaw: number };
const pose = (hip: P, sh: P, arch: number, hn: P, hf: P, fn: P, ff: P, more: Partial<Pose> = {}): Pose => ({ hip, sh, arch, paws: { hn, hf, fn, ff }, fold: [0, 0, 0, 0], head: [0, 0, 0], ear: 0, jaw: 0, ...more });
export const poses = {
  stand: pose([-19, 0], [19, -2], 1, [-19, 29], [-13, 29], [19, 29], [24, 29]),
  /** 起跳前坐低，往后缩 */
  crouch: pose([-19, 9], [15, 9], 6, [-10, 29], [-5, 29], [22, 29], [27, 29], { head: [-2, 5, 0.1], ear: 0.5 }),
  /** 后腿蹬直，前半身已经起来 */
  launch: pose([-22, 5], [21, -8], -1, [-42, 28], [-37, 29], [33, 6], [37, 0], { fold: [0, 0, 0.7, 0.5], head: [3, -2, -0.1], ear: 0.35 }),
  /** 半空打开：四条腿前后伸到头 */
  fly: pose([-24, 0], [23, -3], -2, [-62, 11], [-58, 3], [52, 4], [49, -5], { head: [5, 1, 0.05], ear: 0.75 }),
  /** 最高处收腿 */
  tuck: pose([-18, 0], [18, -2], 7, [-9, 17], [-16, 16], [23, 14], [28, 11], { fold: [0.8, 0.8, 1, 0.9], head: [-1, 0, 0.1], ear: -0.05 }),
  /** 往下扎：前腿并着往前下方伸直 */
  strike: pose([-19, -3], [19, 0], 6, [-24, 15], [-31, 11], [36, 34], [30, 36], { fold: [0.8, 0.7, 0, 0], head: [1, 3, 0.15], ear: 0.45 }),
  /** 前脚先着地，后半身还在上头 */
  land: pose([-21, -7], [17, 8], 5, [-27, 12], [-21, 14], [21, 29], [27, 29], { fold: [0.7, 0.8, 0, 0], head: [2, 4, 0.05], ear: -0.2 }),
} as const satisfies Record<string, Pose>;
const mixAny = <T,>(a: T, b: T, k: number): T => (typeof a === 'number' ? lerp(a, b as number, k) : Array.isArray(a) ? a.map((v, i) => mixAny(v, (b as unknown[])[i], k)) : Object.fromEntries(Object.keys(a as object).map((n) => [n, mixAny((a as Record<string, unknown>)[n], (b as Record<string, unknown>)[n], k)]))) as T;
export const mixPose = (a: Pose, b: Pose, k: number): Pose => (k <= 0 ? a : k >= 1 ? b : mixAny(a, b, k));
/** 一串 [时刻, 姿势]，中间平滑过渡 */
export const poseTrack = (keys: readonly (readonly [number, Pose])[], t: number): Pose => { let i = 0; while (i < keys.length - 2 && t >= keys[i + 1]![0]) i++; const [a, b] = [keys[i]!, keys[i + 1]!]; return mixPose(a[1], b[1], smoothstep01(clamp01((t - a[0]) / (b[0] - a[0])))); };
/**
 * 飞奔：一圈四拍，两次腾空。0 四脚收在肚子底下腾空，后脚一前一后落地往后蹬，0.48 前后打开腾空，前脚一前一后落地，再收拢。
 * 脚着地那段匀速往后走，一圈身子往前 stride 粒，地要按这个速度退，脚才不打滑。
 */
export const stride = 150;
export const gallop = (c: number): Pose & { lift: number } => {
  const f = c - Math.floor(c), w = (n: number, lag = 0) => Math.sin(2 * Math.PI * (n * f - lag)), gather = 0.5 + 0.5 * Math.cos(2 * Math.PI * f), lift = 3.2 * Math.cos(4 * Math.PI * f) + 1.6 * (1 - gather), half = lerp(24.5, 17.5, gather);
  const hip: P = [-half, 3.6 * w(1) - 0.5], sh: P = [half, -4.6 * w(1) - 2];
  const foot = (at: number, down: number, from: number, front: number, high: number): { p: P; fold: number } => {
    const u = f - at - Math.floor(f - at), back = front - stride * down;
    if (u < down) return { p: [from + front - stride * u, floorY + lift], fold: 0 };
    const v = (u - down) / (1 - down), e = v * v * (3 - 2 * v), up = Math.sin(Math.PI * v ** 0.85);
    return { p: [from + lerp(back, front, e) - 9 * Math.sin(2 * Math.PI * v), floorY + lift - high * up], fold: Math.sin(Math.PI * v) ** 1.4 };
  };
  const [hn, hf, fn, ff] = [foot(0.1, 0.27, -20, 19, 13), foot(0.03, 0.27, -20, 19, 14), foot(0.66, 0.26, 19, 21, 12), foot(0.58, 0.26, 19, 21, 13)];
  return { hip, sh, arch: lerp(-2, 9, gather), paws: { hn: hn.p, hf: hf.p, fn: fn.p, ff: ff.p }, fold: [hn.fold, hf.fold, fn.fold, ff.fold], head: [lerp(5, -2, gather), 3.4 * w(1, 0.03) + 0.6 * lift, 0.1 * w(1, 0.12)], ear: 0.34 + 0.24 * w(2, 0.2), jaw: 0, lift };
};
/** 两根骨头：从 a 到 c，折的那一节朝 bend 那边 */
const joint = (a: P, c: P, l1: number, l2: number, bend: 1 | -1): P => { const dx = c[0] - a[0], dy = c[1] - a[1], d = Math.min(l1 + l2 - 0.05, Math.max(Math.abs(l1 - l2) + 0.05, Math.hypot(dx, dy))), n = Math.hypot(dx, dy) || 1, q = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - q * q)); return [a[0] + (dx / n) * q + (dy / n) * h * bend, a[1] + (dy / n) * q - (dx / n) * h * bend]; };
const hindLeg = (hip: P, foot: P, fold: number): P[] => { const a = Math.max(-0.9, Math.min(1.1, -(foot[0] - hip[0]) * 0.028)) + 0.6 * fold, hock: P = [foot[0] + Math.sin(a) * 10.5 - 1.5, foot[1] - Math.cos(a) * 10.5]; return [hip, joint(hip, hock, 14, 14.5, 1), hock, foot]; };
const foreLeg = (sh: P, foot: P, fold: number): P[] => { const a = Math.max(-1.1, Math.min(0.6, -(foot[0] - sh[0]) * 0.03)) + 1.1 * fold, wrist: P = [foot[0] + Math.sin(a) * 7, foot[1] - Math.cos(a) * 7]; return [sh, joint(sh, wrist, 10.5, 13.5, -1), wrist, foot]; };

/** 一条腿：上半截是毛色，下半截是黑袜子，脚尖往前搭一点 */
const leg = (g: C2, pts: readonly P[], wide: readonly number[], color: string, sock: string) => {
  const n = 12, total = pts.length - 1;
  for (let i = 0; i < total; i++) for (let j = 0; j <= n; j++) { const k = j / n, along = i + k, [a, b] = [pts[i]!, pts[i + 1]!]; g.fillStyle = along > total - 1.35 ? sock : color; g.beginPath(); g.arc(lerp(a[0], b[0], k), lerp(a[1], b[1], k) - (i === total - 1 ? wide[total]! * k : 0), lerp(wide[i]!, wide[i + 1]!, k), 0, 7); g.fill(); }
  const toe = pts[total]!; g.fillStyle = sock; g.beginPath(); g.ellipse(toe[0] + 2, toe[1] - 1.7, 3.6, 1.9, 0, 0, 7); g.fill();
};
/** 侧面 */
const side = (g: C2, p: Pose, coat: Coat, tails: readonly Tail[], phase: number, whip: (s: number) => number) => {
  const { hip, sh, arch, paws, fold } = p, between = (k: number): P => [lerp(hip[0], sh[0], k), lerp(hip[1], sh[1], k) - arch * Math.sin(Math.PI * k)];
  tails.forEach((t, i) => paintTail(g, [hip[0] - 6, hip[1] - 4], t, coat, phase + i * 0.7, whip));
  leg(g, hindLeg([hip[0] + 1, hip[1] + 1], paws.hf, fold[1]), [7, 4.4, 2.6, 2], coat.dark, coat.sock);
  leg(g, foreLeg([sh[0] - 1, sh[1] + 3], paws.ff, fold[3]), [5, 3.4, 2.4, 2], coat.dark, coat.sock);
  const skull: P = [sh[0] + 17 + p.head[0], sh[1] - 15 + p.head[1]], loin = between(0.32), mid = between(0.55), rib = between(0.8);
  // 身子：背线、肚线各走各的，腰细、胸深
  smooth(g, [[hip[0] - 9, hip[1] - 1], [hip[0] - 5, hip[1] - 8.5], [hip[0] + 5, hip[1] - 9.5 - arch * 0.35], [loin[0], loin[1] - 7.5], [mid[0], mid[1] - 7.5], [rib[0], rib[1] - 8.5], [sh[0] + 3, sh[1] - 11], [skull[0] - 9, skull[1] - 6], [skull[0] + 3, skull[1] - 5], [skull[0] + 1, skull[1] + 8], [sh[0] + 10, sh[1] + 3], [sh[0] + 4, sh[1] + 10], [rib[0], rib[1] + 9.5], [mid[0], mid[1] + 7], [loin[0], loin[1] + 5.5], [hip[0] + 3, hip[1] + 9], [hip[0] - 7, hip[1] + 7]]); g.fillStyle = coat.base; g.fill();
  smooth(g, [[hip[0] - 5, hip[1] - 7], [hip[0] + 5, hip[1] - 8.6 - arch * 0.35], [loin[0], loin[1] - 6.8], [mid[0], mid[1] - 6.8], [rib[0], rib[1] - 7.8], [sh[0] + 3, sh[1] - 10], [skull[0] - 7, skull[1] - 4], [sh[0] + 3, sh[1] - 6], [rib[0], rib[1] - 4], [mid[0], mid[1] - 3.6], [loin[0], loin[1] - 3.6], [hip[0] + 3, hip[1] - 5]]); g.fillStyle = coat.light; g.fill();
  smooth(g, [[skull[0] + 2, skull[1] + 6], [sh[0] + 11, sh[1] + 1], [sh[0] + 6, sh[1] + 11], [rib[0], rib[1] + 9.8], [mid[0], mid[1] + 7.2], [loin[0] + 3, loin[1] + 5.4], [mid[0], mid[1] + 4], [rib[0], rib[1] + 5.4], [sh[0] + 1, sh[1] + 4], [sh[0] + 5, sh[1] - 5], [skull[0] - 6, skull[1] + 5]]); g.fillStyle = coat.cream; g.fill();
  leg(g, hindLeg([hip[0], hip[1] + 1], paws.hn, fold[0]), [9, 5.2, 2.9, 2.2], coat.base, coat.sock);
  leg(g, foreLeg([sh[0] + 1, sh[1] + 3], paws.fn, fold[2]), [6.2, 3.8, 2.6, 2.2], coat.base, coat.sock);
  // 头：以脑袋正中为原点；耳朵绕根往后倒，下巴单独张
  g.save(); g.translate(...skull); g.rotate(p.head[2]);
  const ear = (root: P, tip: P, w: P, color: string, inner?: string) => { g.save(); g.translate(...root); g.rotate(-p.ear); sharp(g, [[0, 0], tip, w]); g.fillStyle = color; g.fill(); if (inner) { sharp(g, [[2.4, -2.4], [tip[0] + 1.6, tip[1] + 7], [w[0] - 3.6, w[1] - 1.4]]); g.fillStyle = inner; g.fill(); } g.restore(); };
  ear([0, -6], [3, -19], [10, -1], coat.dark); 
  sharp(g, [[9, 7], [22, 5.4], [21, 8.6], [10, 11]].map(([x, y]): P => { const c = Math.cos(p.jaw), s = Math.sin(p.jaw), [dx, dy] = [x! - 6, y! - 6]; return [6 + dx * c - dy * s, 6 + dx * s + dy * c]; })); g.fillStyle = coat.cream; g.fill();
  smooth(g, [[-10, -6], [-2, -13], [8, -10], [14, -2], [24, 3], [22, 7], [12, 8.5], [0, 11], [-9, 5]]); g.fillStyle = coat.base; g.fill();
  sharp(g, [[24, 5], [12, 3], [4, 4], [-4, -2], [-12, 6], [-5, 8], [-7, 14], [1, 11], [12, 9.4], [22, 7.8]]); g.fillStyle = coat.cream; g.fill();
  ear([-9, -5], [-2, -22], [12, -4], coat.base, coat.sock);
  g.fillStyle = coat.sock; g.fillRect(22, 1.6, 3, 3);
  sharp(g, [[5, -3.6], [11, -2.4], [10, 0.8], [6, -0.4]]); g.fillStyle = coat.eye; g.fill();
  g.restore();
};
/** 正面蹲坐，尾巴在身后散开 */
const front = (g: C2, coat: Coat, tails: readonly Tail[], phase: number, sink: number) => {
  tails.forEach((t, i) => paintTail(g, [0, 6 - sink * 6], t, coat, phase + i * 0.9));
  if (sink >= 1) return;
  g.save(); g.scale(1 - 0.5 * sink, 1 - 0.5 * sink);
  smooth(g, [[-9, -14], [9, -14], [16, 4], [21, 22], [17, 34], [0, 35], [-17, 34], [-21, 22], [-16, 4]]); g.fillStyle = coat.base; g.fill();
  smooth(g, [[-21, 20], [-14, 14], [-10, 24], [-12, 34], [-20, 33]]); g.fillStyle = coat.dark; g.fill(); smooth(g, [[21, 20], [14, 14], [10, 24], [12, 34], [20, 33]]); g.fill();
  for (const s of [-1, 1]) { limb(g, [[s * 6, 8], [s * 6, 22], [s * 6, 33]], [5, 4, 3.6], coat.base, coat.sock); }
  sharp(g, [[-13, -12], [13, -12], [10, 4], [5, 2], [4, 12], [0, 8], [-4, 12], [-5, 2], [-10, 4]]); g.fillStyle = coat.cream; g.fill();
  for (const s of [-1, 1]) { sharp(g, [[s * 4, -34], [s * 19, -55], [s * 20, -27]]); g.fillStyle = coat.base; g.fill(); sharp(g, [[s * 9, -34], [s * 17, -48], [s * 17, -30]]); g.fillStyle = coat.sock; g.fill(); }
  smooth(g, [[-10, -37], [10, -37], [21, -27], [22, -18], [9, -9], [0, -4], [-9, -9], [-22, -18], [-21, -27]]); g.fillStyle = coat.base; g.fill();
  sharp(g, [[0, -36], [4, -26], [0, -20], [-4, -26]]); g.fillStyle = coat.light; g.fill();
  for (const s of [-1, 1]) { sharp(g, [[s * 1, -5], [s * 3, -17], [s * 13, -20], [s * 24, -22], [s * 20, -13], [s * 9, -8]]); g.fillStyle = coat.cream; g.fill(); sharp(g, [[s * 4, -18.5], [s * 7, -23], [s * 16, -28], [s * 15, -22], [s * 8, -17.5]]); g.fillStyle = coat.eye; g.fill(); sharp(g, [[s * 9, -21.5], [s * 13, -24], [s * 12, -20.5]]); g.fillStyle = coat.light; g.fill(); }
  g.fillStyle = coat.sock; g.fillRect(-2, -9, 4, 3);
  g.restore();
};

export type FoxLook = { x: number; y: number; size: number; turn?: number; coat?: Coat; tails: readonly Tail[]; phase?: number; view: 'side' | 'front'; pose?: Pose; /** 尾巴从根到尖（0～1）各多甩几弧度：跟着身子晚一步 */ whip?: (s: number) => number; sink?: number; /** 横着拉长、竖着压扁 */ stretch?: P; flip?: boolean };
const put = (g: C2, f: FoxLook) => {
  const [sx, sy] = f.stretch ?? [1, 1], coat = f.coat ?? flame;
  g.translate(f.x, f.y); g.rotate(f.turn ?? 0); g.scale(f.size * sx * (f.flip ? -1 : 1), f.size * sy);
  if (f.view === 'side') side(g, f.pose ?? poses.stand, coat, f.tails, f.phase ?? 0, f.whip ?? (() => 0)); else front(g, coat, f.tails, f.phase ?? 0, f.sink ?? 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
};
/** 画好的狐狸单独一张：贴到画面上，也拿去当发光的底 */
export const foxSheet = (f: FoxLook): HTMLCanvasElement => {
  const g = sheetOf(), coat = f.coat ?? flame;
  put(g, f);
  harden(g, [coat.base, coat.light, coat.dark, coat.cream, coat.sock, coat.eye, ...f.tails.map((t) => t.tip), ...(f.tails.some((t) => t.hot) ? ['#fff6dc'] : [])], coat.edge);
  return g.canvas;
};

/** 狐狸身上的一点（以身子正中为原点）落在画面哪里 */
export const spotOf = (f: FoxLook, [px, py]: P): P => { const [sx, sy] = f.stretch ?? [1, 1], x = px * f.size * sx * (f.flip ? -1 : 1), y = py * f.size * sy, a = f.turn ?? 0; return [f.x + x * Math.cos(a) - y * Math.sin(a), f.y + x * Math.sin(a) + y * Math.cos(a)]; };
/** 第 i 条尾巴的尖 */
export const tipOf = (f: FoxLook, i: number): P => { const p = f.pose ?? poses.stand, root: P = f.view === 'side' ? [p.hip[0] - 6, p.hip[1] - 4] : [0, 6 - (f.sink ?? 0) * 6]; return spotOf(f, tailLine(root, f.tails[i]!, (f.phase ?? 0) + i * (f.view === 'side' ? 0.7 : 0.9), f.view === 'side' ? f.whip ?? (() => 0) : () => 0).at(-2)!); };
/** 嘴叼东西的地方 */
export const mouthOf = (f: FoxLook): P => { const p = f.pose ?? poses.stand, c = Math.cos(p.head[2]), s = Math.sin(p.head[2]); return spotOf(f, [p.sh[0] + 17 + p.head[0] + 23 * c - 8 * s, p.sh[1] - 15 + p.head[1] + 23 * s + 8 * c]); };
