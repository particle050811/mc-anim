// 6-3-8、6-3-10 的机位：卫兵身后看坑 → 绕到两人正面 → 往后退一点看两人跳出去（跳下镜）；硬切到池子西头低处看落水（落水镜）；切到坑口，在两人右前方跟拍、看他们跳进竖井，再升到坑南边看卫兵围坑。
import type { V3 } from '@engine/model/parts.tsx';
import { D2R, add, sub, norm, slerpDir, town } from './工具.ts';
import { cues } from './时间线.ts';
import { WALK, innerEdgeY, liuStand, huangStand, shaftMouth } from './站位.ts';
import { pitGround } from './二人.ts';
import { smoothstep01, lerp, lerpV } from '@engine/core/数学.ts';
import { lensToFov } from '@engine/core/机位.ts';

// ---------- 机位 ----------
export type Cam = { pos: V3; tgt: V3; lens: number };
const withDir = (pos: V3, d: V3, lens: number): Cam => ({ pos, tgt: add(pos, [d[0] * 100, d[1] * 100, d[2] * 100]), lens });
const lookDir = (c: Cam) => norm(sub(c.tgt, c.pos));
const camLerp = (a: Cam, b: Cam, k: number): Cam => withDir(lerpV(a.pos, b.pos, k), slerpDir(lookDir(a), lookDir(b), k), Math.exp(lerp(Math.log(a.lens), Math.log(b.lens), k)));
const chest = (standPos: V3, h = 1.25): V3 => add(standPos, [0, 0, h]);
const pairCenter = lerpV(chest(liuStand, 1.2), chest(huangStand, 1.2), 0.5);

// ① 卫兵身后：城墙外、比走道高 7 米多，越过 2～5 号卫兵的肩看路口的坑，卫兵在画面下半、坑在正中；慢慢往前飘
const C1a: Cam = { pos: town(44.5, 216.5, WALK + 7.6), tgt: add(shaftMouth(), [0, 0, 2]), lens: 36 };
const C1b: Cam = { pos: town(43.2, 214.6, WALK + 7.0), tgt: add(shaftMouth(), [0, 0, 1.5]), lens: 37 };
// ② 两人正面（城里半空，比走道高 1.5 米），中景；右后方是那排卫兵
const C2: Cam = { pos: town(23.0, innerEdgeY - 6.6, WALK + 1.5), tgt: pairCenter, lens: 30 };
// ③ 黄叛说话时慢慢往右推一点，把右边的卫兵也带进来
const C3: Cam = { pos: town(24.4, innerEdgeY - 5.6, WALK + 1.3), tgt: add(pairCenter, [1.6, 0, 0]), lens: 30 };
// ④ 跳下镜：出发时往后、往上退几米，城里半空比走道高 2.5 米，稍往下看墙头：两人在左边门楼旁从内沿跳出去、往下掉，卫兵从右边跑向内沿；
// 退到以后再慢慢往后飘一点
const C4a: Cam = { pos: town(22.3, 187.5, WALK + 2.5), tgt: town(25.5, innerEdgeY, WALK - 0.7), lens: 20 };
const C4b: Cam = { pos: town(22.2, 187.0, WALK + 2.6), tgt: town(25.5, innerEdgeY, WALK - 0.8), lens: 20 };
// ⑤ 落水镜：池子西头环城路上空、离地 3.5 米，顺着池子往东、稍往上看：两人先后砸进近处的水里，卫兵一个接一个从墙头掉进画面、沿池子落水，
// 两人蹚到南池沿爬上岸、朝镜头这边往西跑（从镜头底下跑出画）；整镜慢慢往右下摇一点跟着上岸
const C5a: Cam = { pos: town(15.5, 190.4, 3.7), tgt: town(34, 196, 5.5), lens: 20 };
const C5b: Cam = { pos: town(15.3, 190.2, 3.8), tgt: town(33, 195, 4.4), lens: 20 };
// ⑥ 坑口：跟拍两人冲向井口、先后跳进去。原来在坑南边 8 米高正对着两人往下看（C10a → C10b），前倾、腾空、步幅都顺着视线看不出来
// （用户 12-02 看第 27 帧：「移动方式还是竞走？」）。现在机位在两人西边侧着跟拍、一起往南跑：刘心忠西边 4.5 米、比他靠前（南）0.3 米、离地 1.5 米、16 毫米，
// 离正前方约 86°，步幅、后腿蹬直、腾空横着读得出来；两人在画里往右走，接落水镜里两人往右下出画的走向。
//   第二版在他右前方 3.8 米、靠前 2 米（离正前方 62°），第 18～33 帧又正赶上机位升起来往下压，步幅顺着视线看不出（第三版三看甲 严重 1）。
//   再往西退、换长焦（5.5 米、20 毫米试过），画里会带上东北、东南几公里外的区段，完整的 主世界-116 里也没有（见下面 PIT.under 那条），所以停在这里
// 刘心忠起跳前 0.2 秒起，机位一边刹住一边用 0.45 秒升到 4.6 米、退到坑西沿外（井心西 5.5、北 3.5），镜头 0.25 秒内往下压、看着井口，
// 两人先后跳进去（4.6 米：上沿压在地平线下以后，两人跳到最高时头顶还在画里；黄叛从碎块上起跳，头顶最高 14.1）；
// 黄叛落到井沿下面以后升起来、绕到 C10b（坑南边 7.6 米高往下看），卫兵围坑那一截和原来一样。
// 机位走的这一路正下方都是平地（竖井4x.坑面 查过：前后左右 0.35 米内没有碎块，最低离地 1.5 米），不碰方块
const C10b: Cam = { pos: add(shaftMouth(), [2.2, -10.2, 7.6]), tgt: add(shaftMouth(), [-0.4, 2.0, -2.4]), lens: 25 };
const PIT = { side: 4.5, ahead: 0.3, h: 1.5, stop: [-5.5, 3.5, 4.6] as const, lens: 16, under: 4, riseAt: 0.2, riseSec: 0.45, pressSec: 0.25 };
// 平滑的下限：x 远大于 floor 时就是 x，远小于时贴着 floor，w 是过渡宽（格）
const softFloor = (x: number, floor: number, w: number) => floor + w * Math.log1p(Math.exp((x - floor) / w));
// 升起来以后镜头往下压，画面上沿在地平线下 PIT.under 度：从坑西沿看井口是朝东南，那边 5～18 公里外的区段完整的 主世界-116 里没有
// （照抄远景要的两版样本池不在本机，重烘还会让读 主世界-116 的段全过期，所以不重烘、不往那边看远处）。上沿以上本来也只是街对面的房子
const FILM_ASPECT = 16 / 9; // 成片 3840×2160
const topUnderHorizon = -((lensToFov(PIT.lens, FILM_ASPECT) / 2 + PIT.under) * D2R);
const pressDown = (pos: V3, tgt: V3): V3 => {
  const d = sub(tgt, pos);
  const h = Math.hypot(d[0], d[1]);
  return Math.atan2(d[2], h) <= topUnderHorizon ? tgt : [tgt[0], tgt[1], pos[2] + h * Math.tan(topUnderHorizon)];
};
const pitTrack = (t: number): Cam => {
  const cue = cues;
  const c = shaftMouth();
  const liu = pitGround('刘', t);
  const huang = pitGround('黄', t);
  const rise = smoothstep01((t - (cue.liuEntersShaft - PIT.riseAt)) / PIT.riseSec);
  const press = smoothstep01((t - (cue.liuEntersShaft - PIT.riseAt)) / PIT.pressSec);
  const pos: V3 = [
    lerp(liu[0] - PIT.side, c[0] + PIT.stop[0], rise),
    softFloor(liu[1] - PIT.ahead, c[1] + PIT.stop[1], 1.2),
    c[2] + lerp(PIT.h, PIT.stop[2], rise),
  ];
  // 看哪：刘心忠胸口带一点黄叛（两人都在画里）→ 快起跳时把井口带进来 → 各自跳起来、落到井沿下面（起跳后 0.55～0.85 秒）以前一直带着。
  // 黄叛在刘心忠身后十来米，权重一直是 1：低了他出左画边（0.3 时第 0～2、27～31 帧出画），看的方向也偏向东南，压下来以前带上完整包里没有的远处区段
  const chest = (p: V3): V3 => [p[0], p[1], Math.max(p[2], c[2]) + 1.1];
  const mouth: V3 = [c[0], c[1] + 2.0, c[2] - 0.2];
  const gone = (takeoff: number) => 1 - smoothstep01((t - takeoff - 0.55) / 0.3);
  const weights: [V3, number][] = [
    [chest(liu), gone(cue.liuEntersShaft)],
    [chest(huang), gone(cue.huangEntersShaft)],
    [mouth, 0.7 * smoothstep01((t - (cue.liuEntersShaft - 0.4)) / 0.35) + 0.3],
  ];
  const sum = weights.reduce((a, [, w]) => a + w, 0);
  const tgt = weights.reduce((a, [p, w]) => add(a, [(p[0] * w) / sum, (p[1] * w) / sum, (p[2] * w) / sum]), [0, 0, 0] as V3);
  const run: Cam = { pos, tgt: lerpV(tgt, pressDown(pos, tgt), press), lens: PIT.lens };
  const k = smoothstep01((t - (cue.huangEntersShaft + 0.7)) / 1.0);
  return k <= 0 ? run : camLerp(run, C10b, k);
};

// 绕到两人正面：以两人中间为圆心，方向按球面插值、距离按对数插值（从卫兵身后越过走道、绕到城里一侧），视线从坑转到两人
const orbit = (k: number): Cam => {
  const o0 = sub(C1b.pos, pairCenter);
  const o1 = sub(C2.pos, pairCenter);
  const dir = slerpDir(norm(o0), norm(o1), k);
  const radius = Math.exp(lerp(Math.log(Math.hypot(...o0)), Math.log(Math.hypot(...o1)), k));
  const pos = add(pairCenter, [dir[0] * radius, dir[1] * radius, dir[2] * radius + 2.5 * Math.sin(Math.PI * k)]);
  const look = slerpDir(lookDir(C1b), norm(sub(pairCenter, pos)), smoothstep01(k / 0.55));
  return withDir(pos, look, Math.exp(lerp(Math.log(C1b.lens), Math.log(C2.lens), k)));
};
// 关键机位（编排秒 → 机位），相邻两个之间缓进缓出；绕 那一段单独算（见上）；落水镜、切坑 那一刻硬切
const buildCamKeys = (): [number, Cam][] => {
  const cue = cues;
  return [
    [0, C1a],
    [cue.orbit[0], C1b],
    [cue.orbit[1], C2],
    [cue.setOff - 0.1, C3],
    [cue.liuTakeoff + 0.4, C4a],
    [cue.jumpCut, C4b],
  ];
};
const camKeys = buildCamKeys();
export const camPose = (t: number): Cam => {
  const cue = cues;
  if (t >= cue.cutToPit) return pitTrack(t);
  if (t >= cue.splashShot) return camLerp(C5a, C5b, smoothstep01((t - cue.splashShot) / (cue.cutToPit - cue.splashShot)));
  if (t >= cue.orbit[0] && t < cue.orbit[1]) return orbit(smoothstep01((t - cue.orbit[0]) / (cue.orbit[1] - cue.orbit[0])));
  for (let i = 1; i < camKeys.length; i++) {
    const [t0, camA] = camKeys[i - 1];
    const [t1, camB] = camKeys[i];
    if (t < t1) return camLerp(camA, camB, smoothstep01((t - t0) / (t1 - t0)));
  }
  return camKeys[camKeys.length - 1][1];
};
