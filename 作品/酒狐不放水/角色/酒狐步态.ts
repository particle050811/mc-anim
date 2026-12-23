// 酒狐跑步的步态：按速度定步频和步幅，前脚掌着地那几帧钉在地上，蹬到后腿伸直、脚尖离地，腾空时前后劈开、前腿抬平，再落下来屈膝缓一下。纯函数。
// 坐标是髋关节底下那个竖直平面（往前、往上，像素），角度对着世界的竖直方向；换成姿势时扣掉身子前倾（酒狐姿势.ts 的 foxRun）。
// 步频取 跑步.ts 的 runCadence（用户 10-20：摆腿频率不要这么高，每秒最多 3.75 个来回），编排积周期数要用同一个，脚才不打滑。
import { clamp, hermite, lerp, mod, smoothstep } from '@engine/core/数学.ts';
import { runCadence } from '@库/角色/跑步.ts';
import { pixel, standOnToe } from './酒狐腿.ts';

/** 步频（周期/秒）：一个周期左右各一步 */
export const foxCadence = runCadence;
type Joints = { thigh: number; knee: number; foot: number };

/** 腾空那一段的关键姿态，按离地到落地的进度排：蹬直了往后拖、小腿收到臀下、大腿抬平、小腿甩出去。慢跑一套、冲刺一套 */
const knots = [0.13, 0.42, 0.66, 0.85] as const;
const jog = { thigh: [-26, 12, 50, 42], knee: [44, 100, 90, 48], foot: [36, 20, 4, -2] } as const;
const sprint = { thigh: [-50, 6, 78, 66], knee: [24, 120, 102, 58], foot: [46, 34, 22, 8] } as const;
/** 过这几个点的光滑曲线（切线取左右两点的斜率） */
const through = (xs: readonly number[], ys: readonly number[], x: number) => {
  let i = 1;
  while (i < xs.length - 3 && x > xs[i + 1]!) i++;
  const h = xs[i + 1]! - xs[i]!, slope = (j: number) => (ys[j + 1]! - ys[j - 1]!) / (xs[j + 1]! - xs[j - 1]!);
  return hermite(ys[i]!, slope(i) * h, ys[i + 1]!, slope(i + 1) * h, (x - xs[i]!) / h);
};

/** cycles 每加 1 左右各一步（整数 = 右脚落地），v 格/秒。hip 是髋离地多高（像素），swing 右腿在前 1、左腿在前 −1，press 踩地那一下 0～1，effort 0 慢跑 → 1 冲刺 */
export const foxGait = (cycles: number, v: number) => {
  const effort = smoothstep(2, 20, v), perCycle = Math.max(1, v) / pixel / Math.max(0.35, foxCadence(Math.max(1, v)));
  // 脚尖在髋前多远落地、髋后多远离地；这一段身子走过去要几成周期
  const front = lerp(8, 10.5, effort), back = lerp(9.5, 11.2, effort), stance = clamp((front + back) / perCycle, 0.08, 0.46);
  // 髋：落地、离地时一样高，踩着的时候往下压，腾空往上拱，接缝处速度连着
  const touch = lerp(17.3, 15.9, effort), rise = lerp(1.3, 2.7, effort), sink = Math.min(1.5, (4 * rise * stance) / (Math.PI * (0.5 - stance)));
  const planted = (k: number): Joints => standOnToe(lerp(front, -back, k), touch - sink * Math.sin(Math.PI * k), lerp(46, 62, effort) * smoothstep(0.3, 1, k));
  const [down, mid, off] = [planted(0), planted(0.5), planted(1)], pad = (0.5 * stance) / (1 - stance);
  const leg = (phase: number): Joints => {
    if (phase < stance) return planted(phase / stance);
    const x = (phase - stance) / (1 - stance), xs = [-pad, 0, ...knots, 1, 1 + pad];
    const joint = (n: keyof Joints) => through(xs, [mid[n], off[n], ...jog[n].map((a, i) => lerp(a, sprint[n][i]!, effort)), down[n], mid[n]], x);
    return { thigh: joint('thigh'), knee: joint('knee'), foot: joint('foot') };
  };
  const step = mod(cycles, 0.5), air = (step - stance) / (0.5 - stance);
  return {
    R: leg(mod(cycles, 1)), L: leg(mod(cycles + 0.5, 1)), effort,
    hip: step < stance ? touch - sink * Math.sin((Math.PI * step) / stance) : touch + 4 * rise * air * (1 - air),
    swing: Math.cos(2 * Math.PI * (cycles - stance - 0.68 * (1 - stance))),
    press: step < stance ? Math.sin((Math.PI * step) / stance) : 0,
    /** 这一刻哪只脚踩着地 */
    planted: step >= stance ? null : mod(cycles, 1) < 0.5 ? ('R' as const) : ('L' as const),
  };
};
