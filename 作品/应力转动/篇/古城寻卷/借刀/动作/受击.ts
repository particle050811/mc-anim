// 受击（三人通用）：轻击一缩、重击后仰踉跄、被打飞（腾空翻滚、四肢甩开）、撞墙（背撞上、滑下来坐着）、贴地滑行、爬起来，还有吓僵（屏住、压低、握着兵器发抖）。
// 输入：打来的方向 from（在身子朝向的左边多少度：0 正面、90 左边、−90 右边、180 背后）、强度 strength（0～1）、腾空落地撞墙的时刻；轨迹由打击反馈那一路给，这里只给姿势和建议的小位移。
// 正面挨打往后仰（pitch 正）、背后挨打往前扑；侧面挨打往另一边倒（root.bank，侧倾.tsx）、头和胸往外甩。躺着、坐着、滑着的段标 settle（着地.ts 贴地）。
// 节奏照 Linker skill 的受击：2～3 帧到最狠、停 2～6 帧再缓（YSM 默认动作 attacked 是 24 帧下 3～4 帧到顶，这里更快）；四肢乱甩、发抖都是固定频率的正弦，不随机。数是 Agent 取的。
import { clamp01 } from '@engine/core/数学.ts';
import { legsTo } from './跑跳.ts';
import { poses, type BladeAim } from './姿势库.ts';
import type { Joints } from './关键帧.ts';
import { f, move, scalarTrack, type BowAim, type Move, type StaffAim } from './招式.ts';

type Pose = Partial<Joints>;
type Hit = { from?: number; strength?: number };
const D2R = Math.PI / 180;
// 打来的方向拆成正面分量 c（正 = 从前面打来）、侧面分量 s（正 = 从左边打来），乘上强度
const parts = (o: Hit) => {
  const k = clamp01(o.strength ?? 0.5);
  const a = (o.from ?? 0) * D2R;
  return { k, c: Math.cos(a) * k, s: Math.sin(a) * k };
};
const wave = (t: number, hz: number, phase = 0) => Math.sin(2 * Math.PI * hz * t + phase);

/** 轻击一缩：2 帧缩到最狠（头往外一甩、肩一耸、膝一软），停 4 帧，12 帧缓回 */
export const flinch = (t0: number, o: Hit = {}): Move => {
  const { k, c, s } = parts({ strength: 0.5, ...o });
  const peak = t0 + f(2);
  return move({
    name: '受击-轻', t0,
    keys: [
      { t: peak, pose: { pitch: 10 * c, headPitch: 16 * c, headYaw: -22 * s, twist: -14 * s, armR: 34, armRRoll: 16, elbowR: 74, armL: 30, armLRoll: 16, elbowL: 80, kneeR: 18 + 16 * k, kneeL: 16 + 16 * k, legR: 10, legL: -2, ground: 1 }, ease: 'snap' },
      { t: peak + f(4), pose: { pitch: 8 * c, headPitch: 12 * c }, ease: 'out' },
      { t: peak + f(16), pose: { ...poses.rest }, ease: 'inOut' },
    ],
    hits: [t0], cancel: peak + f(6), end: peak + f(16),
    root: (t) => {
      const u = scalarTrack([[t0, 0], [peak + f(2), 1, 2]])(t);
      return { fwd: -0.18 * c * u, side: 0.18 * s * u, up: 0, spin: 0, bank: scalarTrack([[t0, 0], [peak, -10 * s, 2], [peak + f(16), 0]])(t) };
    },
  });
};

/** 重击后仰踉跄：3 帧仰到最狠（胸往后折、两臂被甩到前上、一只脚离地），往后踉跄两步（10、18 帧），28 帧往前一探稳住，44 帧站好 */
export const heavyStagger = (t0: number, o: Hit = {}): Move => {
  const { k, c, s } = parts({ strength: 1, ...o });
  const peak = t0 + f(3);
  return move({
    name: '受击-重', t0,
    keys: [
      { t: peak, pose: { pitch: 30 * c, headPitch: 36 * c, headYaw: -30 * s, twist: -22 * s, armR: 74, armRRoll: -40, elbowR: 30, armL: 80, armLRoll: -46, elbowL: 26, legR: 34, kneeR: 54, legL: -10, kneeL: 20, ground: 1 }, ease: 'snap' },
      { t: t0 + f(10), pose: { pitch: 20 * c, headPitch: 20 * c, legL: -30, kneeL: 20, legR: 22, kneeR: 40, armR: 60, armL: 64 }, ease: 'inOut' },
      { t: t0 + f(18), pose: { pitch: 12 * c, headPitch: 10 * c, legR: -26, kneeR: 18, legL: 22, kneeL: 38, armR: 50, armRRoll: -30, armL: 40, armLRoll: -40 }, ease: 'inOut' },
      { t: t0 + f(28), pose: { pitch: -12, headPitch: 14, ...legsTo(-12, [2.5, 10], [-3, 10.2]), armR: 40, armRRoll: -20, elbowR: 40, armL: 36, armLRoll: -24, elbowL: 46, twist: 0, headYaw: 0 }, ease: 'inOut' },
      { t: t0 + f(44), pose: { ...poses.rest }, ease: 'inOut' },
    ],
    hits: [t0], cancel: t0 + f(28), end: t0 + f(44),
    root: (t) => ({
      fwd: -scalarTrack([[t0, 0], [peak, 0.25], [t0 + f(18), 1.1, 2], [t0 + f(28), 1.4, 2]])(t) * c,
      side: scalarTrack([[t0, 0], [peak, 0.25], [t0 + f(18), 1.1, 2], [t0 + f(28), 1.4, 2]])(t) * s,
      up: 0, spin: 0,
      bank: scalarTrack([[t0, 0], [peak, -18 * s, 2], [t0 + f(28), 0]])(t) * Math.max(0.4, k),
    }),
  });
};

/**
 * 被打飞：t0 挨打，3 帧身子往后弓、四肢被甩到前面；之后往后翻滚（滚 turns 圈，默认按强度 0～1 圈，落地时正好背着地），四肢照几个固定频率乱甩；
 * land 那一刻背砸地（接触），之后标 settle 贴地，接 groundSlide / getUp。侧面打来的再横着歪（root.bank）、转一点身（root.spin）。腾空的弧线由编排给。
 */
export const launched = (t0: number, land: number, o: Hit & { turns?: number } = {}): Move => {
  const { k, s } = parts({ strength: 1, ...o });
  const turns = o.turns ?? Math.round(k * 1.2);
  const impact = t0 + f(3);
  const preLand = Math.max(impact + f(2), land - f(4));
  const pitchEnd = 90 + 360 * turns;
  const flail = (t: number): Pose => ({
    armR: 120 + 46 * wave(t, 2.6), armRRoll: -40 - 24 * wave(t, 1.9, 1), elbowR: 30 + 26 * wave(t, 3.1, 2),
    armL: 128 + 44 * wave(t, 2.2, 2.5), armLRoll: -46 - 20 * wave(t, 2.4, 0.4), elbowL: 26 + 24 * wave(t, 2.8, 1.2),
    legR: 50 + 30 * wave(t, 2.1, 0.8), kneeR: 50 + 30 * wave(t, 2.7, 2.2), legL: 30 + 34 * wave(t, 1.8, 3), kneeL: 60 + 26 * wave(t, 2.5, 0.2),
    headPitch: -12 + 14 * wave(t, 1.7, 1.5), twist: 14 * wave(t, 1.3, 0.7),
  });
  const n = Math.max(1, Math.round((preLand - impact) / f(4)));
  const tumble = Array.from({ length: n }, (_, i) => {
    const t = impact + ((i + 1) / n) * (preLand - impact);
    return { t, pose: { pitch: 30 + (pitchEnd - 30) * ((i + 1) / n), ...flail(t) }, ease: 'linear' as const };
  });
  return move({
    name: '受击-打飞', t0,
    keys: [
      { t: impact, pose: { pitch: 30, headPitch: -16, legR: 70, kneeR: 30, legL: 50, kneeL: 60, armR: 120, armRRoll: -30, elbowR: 20, armL: 130, armLRoll: -40, elbowL: 20, twist: -16 * s, ground: 0 }, ease: 'snap' },
      ...tumble,
      { t: land, pose: { pitch: pitchEnd, headPitch: -20, legR: 44, kneeR: 40, legL: 30, kneeL: 62, armR: 124, armRRoll: -72, elbowR: 16, armL: 126, armLRoll: -74, elbowL: 18, twist: 0 }, ease: 'inOut' },
      { t: land + f(3), pose: { pitch: pitchEnd + 6, headPitch: 6, legR: 30, kneeR: 30, legL: 22, kneeL: 44 }, ease: 'snap' },
      { t: land + f(10), pose: { pitch: pitchEnd, headPitch: -6, legR: 22, kneeR: 34, legL: 16, kneeL: 40 }, ease: 'inOut' },
    ],
    hits: [t0, land], cancel: land + f(10), end: land + f(10), air: [t0, land], settle: [land, land + f(10)],
    root: (t) => ({ fwd: 0, side: 0, up: 0, spin: scalarTrack([[t0, 0], [land, 80 * s]])(t), bank: scalarTrack([[t0, 0], [impact, -30 * s], [land, -20 * s], [land + f(6), 0]])(t) }),
  });
};

/**
 * 撞墙：背朝墙飞过去、impact 那一刻背拍在墙上（四肢往前一甩、头往后一磕），3 帧头往前一点、身子一软，粘在墙上 6 帧，
 * 之后 slide 秒（默认 30 帧）顺着墙滑下来，坐在墙根（膝盖支着、手垂着、头耷拉）。滑的高度由编排给（z 从撞上的高度降到地面），坐下以后标 settle。
 */
export const wallSlam = (impact: number, o: { slide?: number } = {}) => {
  const slide = o.slide ?? f(30);
  const stuck = impact + f(6);
  const seated = stuck + slide;
  return {
    ...move({
      name: '受击-撞墙', t0: impact - f(4),
      keys: [
        { t: impact - f(4), pose: { pitch: 18, headPitch: -10, legR: 56, kneeR: 40, legL: 40, kneeL: 56, armR: 110, armRRoll: -30, elbowR: 24, armL: 118, armLRoll: -36, elbowL: 24, ground: 0 }, ease: 'inOut' },
        { t: impact, pose: { pitch: 4, headPitch: 24, legR: 46, kneeR: 16, legL: 38, kneeL: 24, armR: 92, armRRoll: -86, elbowR: 10, armL: 96, armLRoll: -88, elbowL: 10, twist: 0 }, ease: 'snap' },
        { t: impact + f(3), pose: { pitch: -2, headPitch: -26, armR: 60, armRRoll: -50, elbowR: 30, armL: 64, armLRoll: -54, elbowL: 30, legR: 30, kneeR: 30, legL: 24, kneeL: 34 }, ease: 'snap' },
        { t: stuck, pose: { pitch: 0, headPitch: -20, armR: 30, armRRoll: -40, armL: 34, armLRoll: -44 }, ease: 'inOut' },
        { t: seated, pose: { pitch: 0, headPitch: -36, legR: 80, kneeR: 64, legL: 92, kneeL: 86, legRRoll: -10, legLRoll: -14, armR: 8, armRRoll: -26, elbowR: 24, armL: 12, armLRoll: -24, elbowL: 30, twist: 4 }, ease: 'inOut' },
        { t: seated + f(10), pose: { headPitch: -40, armR: 4, armL: 10 }, ease: 'out' },
      ],
      hits: [impact], cancel: seated, end: seated + f(10), air: [impact - f(4), seated], settle: [seated, seated + f(10)],
    }),
    stuck, seated,
  };
};

/** 贴地滑行：仰面躺着、头朝滑的方向（打来的反方向）滑，两手拖在头后、腿并着微抬，身子随地面一颤一颤（固定频率）；整段 settle。滑多远、多快由编排给 */
export const groundSlide = (t0: number, o: { duration?: number } = {}): Move => {
  const d = o.duration ?? f(24);
  const n = Math.max(2, Math.round(d / f(3)));
  const keys = Array.from({ length: n + 1 }, (_, i) => {
    const t = t0 + (i / n) * d;
    const fade = 1 - i / n;
    return { t, pose: { pitch: 92 + 4 * fade * wave(t, 6), headPitch: -18 + 6 * fade * wave(t, 6, 1), legR: 22 + 6 * fade * wave(t, 5, 2), kneeR: 18, legL: 16, kneeL: 26, armR: 150, armRRoll: -26, elbowR: 20, armL: 156, armLRoll: -30, elbowL: 18, twist: 0, headYaw: 0, ground: 0 }, ease: 'linear' as const };
  });
  return move({ name: '受击-贴地滑', t0, keys, hits: [t0], cancel: t0 + d, end: t0 + d, settle: [t0, t0 + d] });
};

/**
 * 爬起来（从仰面躺着）：kip = 鲤鱼打挺（6 帧腿往头上卷、两手撑在耳边，4 帧腿往前下一甩、手一推弹起来，14 帧蹲着落地，30 帧站好）；
 * push = 一般爬起（8 帧坐起、一手往后撑，18 帧单膝跪、30 帧站起来）。站起来以前都标 settle
 */
export const getUp = (t0: number, o: { style?: 'kip' | 'push' } = {}): Move => {
  if ((o.style ?? 'kip') === 'kip')
    return move({
      name: '爬起-鲤鱼打挺', t0,
      keys: [
        { t: t0, pose: { pitch: 90, headPitch: -10, legR: 40, kneeR: 50, legL: 34, kneeL: 56, armR: 150, armRRoll: -30, elbowR: 30, armL: 150, armLRoll: -30, elbowL: 30, ground: 0 }, ease: 'out' },
        { t: t0 + f(6), pose: { pitch: 128, headPitch: -36, legR: 150, kneeR: 64, legL: 146, kneeL: 70, armR: 176, armRRoll: 10, elbowR: 128, armL: 176, armLRoll: 10, elbowL: 128 }, ease: 'inOut' },
        { t: t0 + f(10), pose: { pitch: 40, headPitch: 20, legR: 30, kneeR: 120, legL: 26, kneeL: 124, armR: 120, elbowR: 30, armL: 120, elbowL: 30 }, ease: 'snap' },
        { t: t0 + f(14), pose: { ...legsTo(-24, [2.5, 8.4], [-2.5, 8.6]), headPitch: 24, armR: 50, armRRoll: -20, elbowR: 40, armL: 50, armLRoll: -24, elbowL: 40, ground: 1 }, ease: 'out' },
        { t: t0 + f(30), pose: { ...poses.rest }, ease: 'inOut' },
      ],
      hits: [t0 + f(10), t0 + f(14)], cancel: t0 + f(20), end: t0 + f(30), settle: [t0, t0 + f(14)],
    });
  return move({
    name: '爬起-一般', t0,
    keys: [
      { t: t0, pose: { pitch: 90, headPitch: -10, legR: 30, kneeR: 40, legL: 24, kneeL: 50, armR: 30, armRRoll: -50, elbowR: 20, armL: 30, armLRoll: -50, elbowL: 20, ground: 0 }, ease: 'out' },
      { t: t0 + f(8), pose: { pitch: 26, headPitch: -6, legR: 76, kneeR: 116, legL: 64, kneeL: 100, armL: -46, armLRoll: -10, elbowL: 6, armR: 40, armRRoll: -10, elbowR: 50 }, ease: 'inOut' },
      { t: t0 + f(18), pose: { pitch: -18, headPitch: 14, legR: 18, kneeR: 92, legL: 84, kneeL: 96, armL: 20, armLRoll: 10, elbowL: 60, armR: 60, armRRoll: 10, elbowR: 60 }, ease: 'inOut' },
      { t: t0 + f(30), pose: { ...poses.rest }, ease: 'inOut' },
    ],
    hits: [t0 + f(18)], cancel: t0 + f(24), end: t0 + f(30), settle: [t0, t0 + f(26)],
  });
};

/**
 * 吓僵：4 帧一缩（肩耸起来、胳膊夹紧、两手攥着兵器护在身前、膝盖一软、下巴收着），屏住 duration 秒（默认 1 秒）一动不动、只发抖（几个固定频率的小正弦），
 * 之后 16 帧缓一口气（肩落下来）。weapon 给就带那件兵器的方向（刀横在胸前、弓攥在胸前、杖竖着抱住），抖跟着手一起抖。
 */
export const frozenInFear = (t0: number, o: { duration?: number; weapon?: 'blade' | 'bow' | 'staff' } = {}): Move & { blade?: (t: number) => BladeAim; bow?: (t: number) => BowAim; staff?: (t: number) => StaffAim } => {
  const d = o.duration ?? 1;
  const tight = t0 + f(4);
  const release = tight + d;
  const shake = (t: number) => clamp01((t - tight) / f(6)) * (1 - clamp01((t - release) / f(10)));
  const crouch: Pose = { ...legsTo(-14, [1.5, 10.4], [-1.5, 10.6]), legRRoll: 4, legLRoll: 4, armR: 34, armRRoll: 24, elbowR: 92, armL: 36, armLRoll: 26, elbowL: 96, twist: 0, headPitch: -12, headYaw: 0 };
  const frames = Math.max(1, Math.round(d * 60));
  const tremble = Array.from({ length: frames }, (_, i) => {
    const t = tight + f(i + 1);
    const a = shake(t);
    return {
      t,
      pose: {
        armR: (crouch.armR ?? 0) + 1.8 * a * wave(t, 11), elbowR: (crouch.elbowR ?? 0) + 2.2 * a * wave(t, 9, 2), armL: (crouch.armL ?? 0) + 1.6 * a * wave(t, 13, 1), elbowL: (crouch.elbowL ?? 0) + 2 * a * wave(t, 10, 0.5),
        headYaw: 1.4 * a * wave(t, 7), headPitch: (crouch.headPitch ?? 0) + 1.2 * a * wave(t, 8, 1.3), kneeR: (crouch.kneeR ?? 0) + 1.2 * a * wave(t, 10, 0.4), kneeL: (crouch.kneeL ?? 0) + 1.2 * a * wave(t, 12, 2.1),
      },
      ease: 'linear' as const,
    };
  });
  const m = move({
    name: '吓僵', t0,
    keys: [{ t: tight, pose: crouch, ease: 'snap' }, ...tremble, { t: release + f(16), pose: { ...crouch, armRRoll: 14, armLRoll: 16, legR: crouch.legR, kneeR: 20, kneeL: 20, pitch: -8, headPitch: -4 }, ease: 'inOut' }],
    hits: [tight], cancel: release, end: release + f(16),
  });
  const jitter = (t: number) => 2 * shake(t) * wave(t, 11, 0.3);
  if (o.weapon === 'blade') return { ...m, blade: (t) => ({ drawn: true, angle: 330 + jitter(t), side: -40 + jitter(t) }) };
  if (o.weapon === 'bow') return { ...m, bow: () => ({ pull: 0, nocked: false }) };
  if (o.weapon === 'staff') return { ...m, staff: (t) => ({ angle: 4 + jitter(t), side: -8 }) };
  return m;
};
