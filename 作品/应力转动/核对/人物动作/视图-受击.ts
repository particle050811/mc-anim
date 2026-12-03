// 核对-人物动作：受击的视图（轻击、重击、打飞接贴地滑接鲤鱼打挺、撞墙滑下、一般爬起、三人吓僵）。人面朝东，打来的都是正面（东）或左边（北），纯函数。
// 打飞、撞墙的轨迹这里随手给一条（打击反馈那一路给真的），只为看姿势和贴地。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { onGround, settle } from '@库/角色/着地.ts';
import { arcMoveTimed, withLoc } from '../../篇/古城寻卷/借刀/动作/关键帧.ts';
import { blade as bladePos, full, poses } from '../../篇/古城寻卷/借刀/动作/姿势库.ts';
import { flinch, frozenInFear, getUp, groundSlide, heavyStagger, launched, wallSlam } from '../../篇/古城寻卷/借刀/动作/受击.ts';
import { applyMove, f, placeByRoot, settles, type Move } from '../../篇/古城寻卷/借刀/动作/招式.ts';
import { ARENA_X0, EAST, follow, lane, type Actor, type View, type Who } from './场地.ts';
import { heightOf, moveFrames } from './视图-招式.ts';

const stand = (who: Who, p: V3): FigurePose => ({ ...withLoc(full(who === '李樱' ? poses.guard : poses.rest), p), yaw: EAST });
// 几招按先后叠（后一招盖前一招），脚着地或有一招在 settle 段里就按最低处贴地
const chain = (who: Who, base: FigurePose, ms: readonly Move[], τ: number, groundZ = 0) => {
  let pose = base;
  for (const m of ms) pose = applyMove(pose, m, τ, { blendIn: f(3), blendOut: f(4) });
  return onGround(pose, groundZ, heightOf(who), ms.some((m) => settles(m, τ)));
};
const len = (sec: number) => Math.ceil(sec * 60) / 60;
const bladeOf = (who: Who) => (who === '李樱' ? { ...bladePos.guard } : undefined);

// ---------- 轻击：黄叛正面挨一下、刘心忠左边挨一下 ----------
const lightView: View = (() => {
  const mA = flinch(0.2, { from: 0, strength: 0.6 });
  const mB = flinch(0.2, { from: 90, strength: 0.6 });
  const pA = lane(ARENA_X0 + 10);
  const pB = lane(ARENA_X0 + 10, -1.6);
  return {
    name: '受击-轻（左正面、右左侧）', length: len(mA.end + 0.25), note: '2 帧缩到最狠、停 4 帧、12 帧缓；正面往后仰，侧面往另一边倒',
    cam: () => follow([pA[0], pA[1] - 0.8, 0], 'SE', 5.0, 1.3, 26, 0.9),
    actors: (τ) => [mA, mB].map((m, i): Actor => {
      const who: Who = i === 0 ? '黄叛' : '刘心忠';
      const r = placeByRoot(m, τ, i === 0 ? pA : pB, EAST);
      return { who, pose: chain(who, stand(who, r.loc), [m], τ), bank: r.bank, bankPivot: 0.1 };
    }),
    frames: moveFrames(mA, len(mA.end + 0.25)),
  };
})();

// ---------- 重击后仰踉跄（黄叛，正面） ----------
const heavyView: View = (() => {
  const m = heavyStagger(0.2, { from: 0, strength: 1 });
  const p0 = lane(ARENA_X0 + 10);
  const length = len(m.end + 0.25);
  return {
    name: '受击-重击后仰踉跄-黄叛', length, note: '3 帧仰到最狠、两臂甩到前上，往后踉跄两步（退 1.4 米），28 帧往前一探稳住',
    cam: () => follow([p0[0] - 0.7, p0[1], 0], 'NE', 4.6, 1.3, 26, 0.9),
    actors: (τ) => {
      const r = placeByRoot(m, τ, p0, EAST);
      return [{ who: '黄叛', pose: chain('黄叛', stand('黄叛', r.loc), [m], τ), bank: r.bank, bankPivot: 0.1 }];
    },
    frames: moveFrames(m, length),
  };
})();

// ---------- 打飞 → 贴地滑 → 鲤鱼打挺（黄叛）：正面一下，往后（西）飞 6 米、高 1.8 米、0.55 秒，背着地滑 1.6 米，弹起来 ----------
const launchView: View = (() => {
  const t0 = 0.2;
  const land = t0 + 0.55;
  const mFly = launched(t0, land, { from: 0, strength: 1 });
  const slide0 = land + f(6);
  const slideLen = f(24);
  const mSlide = groundSlide(slide0, { duration: slideLen });
  const mUp = getUp(slide0 + slideLen, { style: 'kip' });
  const p0 = lane(ARENA_X0 + 16);
  const pLand = lane(ARENA_X0 + 10);
  const fly = arcMoveTimed([p0[0], p0[1], 0], pLand, t0, land, 1.8);
  const slideEnd = pLand[0] - 1.6;
  const loc = (τ: number): V3 => {
    if (τ < t0) return p0;
    if (τ < land) return fly.at(τ) as V3;
    const u = clamp01((τ - land) / (slide0 + slideLen - land));
    return [lerp(pLand[0], slideEnd, 1 - (1 - u) * (1 - u)), pLand[1], 0];
  };
  const length = len(mUp.end + 0.3);
  return {
    name: '受击-打飞-贴地滑-鲤鱼打挺-黄叛', length, note: '挨打 3 帧弓身、往后翻着飞（0.55 秒、高 1.8 米），背砸地、滑 1.6 米，鲤鱼打挺 14 帧弹起来',
    cam: (τ) => {
      const p = loc(τ);
      return { pos: [lerp(p0[0], slideEnd, 0.5) + 0.5, p0[1] - 5.6, 3.2], tgt: [p[0], p[1], 0.6 + 0.5 * p[2]], lens: 22 };
    },
    actors: (τ) => {
      const p = loc(τ);
      const r = placeByRoot(mFly, τ, p, EAST);
      const base: FigurePose = { ...stand('黄叛', p), ground: τ >= t0 && τ < land ? 0 : 1 };
      return [{ who: '黄叛', pose: { ...chain('黄叛', base, [mFly, mSlide, mUp], τ), yaw: r.yaw }, bank: r.bank, bankPivot: 0.9 }];
    },
    frames: [10, 14, 20, 27, 34, 41, 45, 49, 58, 66, 76, 84, 90, 98].filter((n) => n < length * 60),
  };
})();

// ---------- 撞墙滑下（刘心忠）：往后（西）飞进一面墙，背拍上去、粘住、顺着墙滑下来坐着 ----------
const wallView: View = (() => {
  const impact = 0.45;
  const m = wallSlam(impact, { slide: f(30) });
  const wallX = ARENA_X0 + 6;
  const p0 = lane(ARENA_X0 + 11, 0, 0.3);
  const hitZ = 1.1;
  // 背贴墙：身子半厚 2 像素（0.12 米）
  const pHit: V3 = [wallX + 0.14, p0[1], hitZ];
  const fly = arcMoveTimed(p0, pHit, impact - 0.3, impact, 0.4);
  const loc = (τ: number): V3 => {
    if (τ < impact - 0.3) return lane(ARENA_X0 + 11);
    if (τ < impact) return fly.at(τ) as V3;
    const u = smoothstep01(clamp01((τ - m.stuck) / (m.seated - m.stuck)));
    return [pHit[0], pHit[1], lerp(hitZ, 0, u)];
  };
  const length = len(m.end + 0.3);
  return {
    name: '受击-撞墙滑下-刘心忠', length, note: '背拍在墙上（四肢往前一甩、头往后一磕），粘 6 帧，30 帧顺着墙滑下来坐在墙根',
    props: [[wallX - 1, p0[1] - 2.5, 0, wallX, p0[1] + 2.5, 4]],
    cam: () => ({ pos: [wallX + 3.2, p0[1] - 4.0, 1.8], tgt: [wallX + 1.2, p0[1], 1.0], lens: 24 }),
    actors: (τ) => {
      const p = loc(τ);
      const base: FigurePose = τ < impact - 0.3 ? stand('刘心忠', p) : { ...stand('刘心忠', p), ...poses.recoil, ground: 0, loc: p, yaw: EAST };
      return [{ who: '刘心忠', pose: chain('刘心忠', base, [m], τ), hurt: τ >= impact && τ < impact + f(10) }];
    },
    frames: [10, 20, 25, 27, 30, 33, 39, 50, 62, 75].filter((n) => n < length * 60),
  };
})();

// ---------- 一般爬起（李樱）：仰面躺着 → 坐起、一手撑地 → 单膝跪 → 站起来 ----------
const getUpView: View = (() => {
  const m = getUp(0.3, { style: 'push' });
  const p0 = lane(ARENA_X0 + 10);
  const length = len(m.end + 0.3);
  const lying: FigurePose = { ...stand('李樱', p0), pitch: 90, legR: 30, kneeR: 40, legL: 24, kneeL: 50, armR: 30, armRRoll: -50, armL: 30, armLRoll: -50, ground: 0 };
  return {
    name: '受击-一般爬起-李樱', length, note: '8 帧坐起、一手往后撑，18 帧单膝跪，30 帧站起来（站起前按最低处贴地）',
    cam: () => follow([p0[0], p0[1], 0], 'SE', 4.0, 1.1, 26, 0.5),
    actors: (τ) => {
      const pose = τ < m.t0 ? settle(lying, 0, 1.875) : chain('李樱', lying, [m], τ);
      return [{ who: '李樱', pose, blade: bladeOf('李樱') }];
    },
    frames: moveFrames(m, length),
  };
})();

// ---------- 吓僵：三人并排（李樱攥刀、黄叛攥弓、刘心忠抱杖），屏住 1 秒发抖 ----------
const fearView: View = (() => {
  const who: Who[] = ['李樱', '黄叛', '刘心忠'];
  const ms = who.map((w) => frozenInFear(0.2, { duration: 1, weapon: w === '李樱' ? 'blade' : w === '黄叛' ? 'bow' : 'staff' }));
  const ps = who.map((_, i) => lane(ARENA_X0 + 10, -1.4 * i));
  const length = len(ms[0]!.end + 0.25);
  return {
    name: '吓僵-三人', length, note: '4 帧一缩（耸肩、夹臂、攥着兵器、膝一软、收下巴），屏住 1 秒只发抖（几个固定频率的小正弦），16 帧缓一口气',
    cam: () => ({ pos: [ps[1]![0] + 5.0, ps[1]![1] - 1.6, 1.4], tgt: [ps[1]![0], ps[1]![1], 0.95], lens: 26 }),
    actors: (τ) =>
      who.map((w, i): Actor => {
        const m = ms[i]!;
        return { who: w, pose: chain(w, stand(w, ps[i]!), [m], τ), blade: w === '李樱' ? (m.blade?.(τ) ?? bladeOf(w)) : undefined, bow: m.bow?.(τ), staff: m.staff?.(τ) };
      }),
    frames: [10, 12, 14, 20, 30, 40, 60, 75, 90, 100].filter((n) => n < length * 60),
  };
})();

export const hitViews: View[] = [lightView, heavyView, launchView, wallView, getUpView, fearView];
