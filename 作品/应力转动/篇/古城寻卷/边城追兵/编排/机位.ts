// 6-3-8、6-3-10 的机位：
// - 6-二人登场（0～5.82s）：卫兵身后看坑 → 绕到两人正面 → 轻推带入卫兵（与旧版 100% 一致）；
//   末 2 秒方案 A（5.82～8.00s）：取消旧落水池硬切，从 C3 单一连续丝滑后拉俯瞰两人蹬城墙内沿腾空跃出，俯冲向机械动力边城。
// - 6-追进竖井（0.00～4.50s，270 帧）：单一连续高空大弧电影轨（全程走主干大街开阔净空走廊 x ∈ [-7.5, +2.5]，
//   越过井北龙门桁架上空 3m+ 零穿楼、零穿桥、零穿 B3 街区），用 smoothRigSpline + smoothCam 保持第 1 条优等线丝滑度（零折角、零反号）。
import type { V3 } from '@engine/model/parts.tsx';
import { add, sub, norm, slerpDir, town } from './工具.ts';
import { cues } from './时间线.ts';
import { WALK, innerEdgeY, liuStand, huangStand, shaftMouth } from './站位.ts';
import { smoothstep01, lerp, lerpV } from '@engine/core/数学.ts';
import { smoothCam, smoothRigSpline, type SplineKey } from '@engine/core/机位.ts';

// ---------- 机位（保留 Cam 与 camLerp 供前半段及副本对照单测使用） ----------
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

// ④ 方案 A 城墙跃出伴随镜（5.82s → 8.00s）：从 C3 零停顿衔接，顺西南主街高空微抬俯拍展开，
//   保证刘心忠与黄叛从蹬垛起跳到高空俯冲全程双人同框居于画面中心，同时上沿不越北城墙天际线（零地形包缺级）。
const wallTakeoffStartSec = cues.setOff - 0.1;
const wallTakeoffKeys: SplineKey[] = [
  [0.0, C3],
  [0.72, { pos: town(22.2, 182.5, WALK + 4.4), tgt: town(21.2, 193.5, WALK - 0.8), lens: 20.5 }],
  [1.48, { pos: town(14.5, 173.5, WALK + 6.2), tgt: town(19.8, 186.5, WALK - 2.6), lens: 19.5 }],
  [cues.cutToPit - wallTakeoffStartSec, { pos: town(7.5, 168.5, WALK + 5.2), tgt: town(18.8, 179.5, WALK - 6.8), lens: 20.0 }],
];
const wallTakeoffRaw = (t: number): Cam =>
  smoothRigSpline(wallTakeoffKeys, t - wallTakeoffStartSec, { startMode: 'stop', endMode: 'moving', tangentMode: 'monotone' });
const wallTakeoffTrack = (t: number): Cam =>
  smoothCam(wallTakeoffRaw, t, {
    posSigmaSec: 0.12,
    posZSigmaSec: 0.14,
    dirSigmaSec: 0.14,
    lensSigmaSec: 0.12,
    minSec: wallTakeoffStartSec,
    maxSec: cues.cutToPit,
    boundary: 'extrapolate',
  });

// ⑤ 6-追进竖井 高空机械跑酷 C2 连续大弧轨（段内 0.00～4.50s，270 帧）：
//   全程行走在主干大街开阔净空走廊 x ∈ [-7.5, +2.5]（合入 B3 全城建筑后 100% 零穿楼；过 y∈[114,120] 龙门时高度 z≥21，高出龙门顶 6.5m+）。
//   采用 24～25mm 电影中广角与 -35°～-60° 俯拍大弧，确保画面上沿射线全程压在地平线以下（零扫出 主世界-116 裁切地形包），
//   同时大气框入氧化铜瓦挑台、Create 6.0 滑索与 5m 大水车双线跑酷、井北龙门蹬跳与粗糙塌陷竖井，偏航单调逆时针无反号。
// 略调松至 23mm 并微退 2m，为外扩至平街 r∈[8.2,8.8] 的 9 名围坑卫兵（尤其西南侧 Guard 8）留出充裕左右安全边距
const C10b: Cam = { pos: add(shaftMouth(), [1.6, -12.4, 8.6]), tgt: add(shaftMouth(), [-0.3, 1.2, -1.8]), lens: 23.0 };
const pitTrackKeys: SplineKey[] = [
  // 0.00s：主街北段高空斜俯拍东运河——同步框出俯冲砸向铜瓦挑台的黄叛、切向第 1 座大水车的刘心忠与北门天桥
  [0.0, { pos: town(-3.5, 172.0, 31.5), tgt: town(17.5, 174.5, 16.0), lens: 24 }],
  // 0.65s：顺主大街平稳南移伴飞——上方黄叛紧扣 Create 6.0 铁链滑索飞掠、下方刘心忠连踏 5m 大水车双线同框！
  [0.65, { pos: town(-5.5, 152.5, 28.6), tgt: town(15.5, 152.0, 12.6), lens: 24 }],
  // 1.15s：滑向运河南段——黄叛 Span 2 冲滑、刘心忠踩上核心第 3 座大水车 waterwheelRimPad 借力弹射腾空！
  [1.15, { pos: town(-7.0, 133.5, 26.0), tgt: town(14.0, 131.5, 10.6), lens: 23.8 }],
  // 1.55s：提前流畅越过井北龙门桁架上空（y=114.0, z=23.2 > 14.5）——俯拍刘心忠/黄叛落踏龙门南挑铁台 gantryLaunch 全身清晰无顶梁遮挡
  [1.55, { pos: town(-7.0, 114.0, 23.2), tgt: town(4.8, 112.2, 10.4), lens: 23.6 }],
  // 2.20s：越龙门后沿西南外弧舒展下压——刘心忠、黄叛先后直扎粗糙塌陷竖井，11364 压斜石砖环与断裂铜管清晰呈现
  [2.2, { pos: town(-6.0, 100.5, 16.5), tgt: town(0.4, 102.0, 2.2), lens: 23.4 }],
  // 3.10s：沿井西南优雅绕转——9 名钻石甲卫兵穿过龙门下方大道疾奔散开围拢平街井沿
  [3.1, { pos: town(-2.5, 90.5, 11.4), tgt: town(-0.55, 101.8, -0.3), lens: 23.2 }],
  // 3.95s → 4.50s：极轻柔滑收停稳于经典井南机位 C10b（衔接 7-回城报告 构图，全员左右留足安全边距）
  [3.95, { pos: town(0.3, 88.4, 9.2), tgt: town(-0.75, 101.7, -1.3), lens: 23.1 }],
  [cues.seg10End - cues.cutToPit, C10b],
];
const pitTrackRaw = (t: number): Cam => smoothRigSpline(pitTrackKeys, t - cues.cutToPit, { startMode: 'moving', endMode: 'stop', tangentMode: 'monotone' });
const pitTrack = (t: number): Cam =>
  smoothCam(pitTrackRaw, t, {
    posSigmaSec: 0.16,
    posZSigmaSec: 0.18,
    dirSigmaSec: 0.18,
    lensSigmaSec: 0.16,
    minSec: cues.cutToPit,
    maxSec: cues.seg10End,
    boundary: 'extrapolate',
  });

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

// 前半段（0～5.82s）原封不动保住 6-二人登场 看过的站位与对白镜头
const preTakeoffCamKeys: [number, Cam][] = [
  [0, C1a],
  [cues.orbit[0], C1b],
  [cues.orbit[1], C2],
  [wallTakeoffStartSec, C3],
];

export const camPose = (t: number): Cam => {
  if (t >= cues.cutToPit) return pitTrack(t);
  if (t >= wallTakeoffStartSec) return wallTakeoffTrack(t);
  if (t >= cues.orbit[0] && t < cues.orbit[1]) return orbit(smoothstep01((t - cues.orbit[0]) / (cues.orbit[1] - cues.orbit[0])));
  for (let i = 1; i < preTakeoffCamKeys.length; i++) {
    const [t0, camA] = preTakeoffCamKeys[i - 1]!;
    const [t1, camB] = preTakeoffCamKeys[i]!;
    if (t < t1) return camLerp(camA, camB, smoothstep01((t - t0) / (t1 - t0)));
  }
  return C3;
};
