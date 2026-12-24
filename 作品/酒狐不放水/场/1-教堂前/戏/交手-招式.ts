// 交手这一段酒狐的招式：每一招拆成蓄（Wind）、打中那一刻（Hit）、收（End）几个关键姿态，角度的写法见 角色/酒狐姿势.ts。纯数据、纯函数。
// 打中那一刻刀要真碰到人：各招的刀尖落点是拿骨骼正解算过的，改手臂、刀尖方向以后要重看打中前后几帧。
import { foxPose, type Aim, type Arm, type FoxPose } from '../../../角色/酒狐姿势.ts';

/** 左手按鞘、右手搭柄（刀在鞘里）。两条手臂的角度是照鞘的位置用骨骼正解解出来的 */
const onHilt = { armR: [-26, 73, -2, 74] as Arm, armL: [69, 17, 1, 93] as Arm };

export const moves = {
  // ── 迎着法术往里冲 ──
  /** 下段撩斩：刀拖在右后，贴地往上撩，把火球一刀两半 */
  splitWind: foxPose({ pitch: -26, bend: 26, twist: -44, head: [36, 34, 0], armR: [40, 0, 38, 6], armL: [-58, -10, -24, 46], legR: [-34, 34, 8], legL: [62, 74, 8], aimR: [0.42, -0.84, -0.3, 0.1, -0.4, -0.9], ears: 0.4 }),
  splitHit: foxPose({ pitch: -16, bend: 6, twist: 4, head: [16, 0, 0], armR: [-84, 6, 6, 6], armL: [26, 0, -46, 24], legR: [20, 30, 8], legL: [26, 20, 8], aimR: [0.06, 0.98, 0.18, 0, -0.18, 0.98] }),
  splitEnd: foxPose({ ground: 0, lift: 0.08, pitch: -2, bend: -18, twist: 40, head: [10, -34, 0], armR: [-168, 26, -6, 8], armL: [44, 0, -64, 12], legR: [58, 60, 8], legL: [-46, 18, 8], aimR: [-0.52, -0.06, 0.85, -0.6, -0.7, -0.4] }),
  /** 边跑边拨：手腕一翻一翻，把飞剑拨开 */
  flickHigh: foxPose({ pitch: -24, bend: 10, twist: 26, head: [22, -22, 0], armR: [-104, 34, -14, 62], armL: [20, 0, -40, 40], aimR: [-0.62, 0.5, 0.6, -0.5, -0.2, 0.8] }),
  flickLow: foxPose({ pitch: -24, bend: 12, twist: -30, head: [22, 26, 0], armR: [-48, -14, 52, 22], armL: [-30, 0, -30, 50], aimR: [0.8, 0.52, 0.3, 0.55, -0.8, 0.1] }),
  /** 转身一圈，用刀背把骷髅头抽回去 */
  batWind: foxPose({ pitch: -10, bend: 14, twist: -58, head: [12, 52, 0], armR: [10, -10, 64, 18], armL: [-70, -30, -10, 40], legR: [-22, 40, 12], legL: [46, 52, 12], aimR: [0.62, -0.78, 0.12, -0.7, -0.6, 0] }),
  batHit: foxPose({ pitch: -12, bend: 6, twist: 6, head: [10, -4, 0], armR: [-86, 4, 8, 4], armL: [-60, 0, -40, 24], legR: [36, 34, 12], legL: [-34, 22, 12], aimR: [0.1, 0.99, 0.06, 0.95, -0.1, 0] }),
  batEnd: foxPose({ pitch: -8, bend: 2, twist: 62, head: [8, -50, 0], armR: [-92, 62, -20, 22], armL: [30, 0, -60, 16], legR: [44, 40, 12], legL: [-44, 20, 14], aimR: [-0.92, 0.1, 0.36, 0.2, 0.95, 0.1] }),
  /** 滑铲：整个人往后躺平，从法术底下钻过去，刀送回鞘里 */
  slideIn: foxPose({ ground: 0, lift: -0.7, pitch: 62, bend: 2, twist: -20, head: [-6, 16, 0], armR: [-40, 20, 40, 30], armL: [64, 0, -50, 10], legR: [40, 2, 6], legL: [34, 82, 12], aimR: [0.6, 0.5, 0.62, 0.3, 0.6, -0.7], ears: 1 }),
  slideSheath: foxPose({ ground: 0, lift: -0.7, pitch: 58, bend: 20, twist: 16, head: [-14, -12, 0], ...onHilt, legR: [46, 2, 6], legL: [34, 84, 12], ears: 1 }),
  /** 居合：从滑铲里弹起来，压到最低 */
  iaiCoil: foxPose({ pitch: -30, bend: 24, twist: 46, head: [44, -40, 0], ...onHilt, legR: [70, 88, 14], legL: [-34, 52, 12], ears: 0.6 }),
  iaiHit: foxPose({ pitch: -10, bend: 2, twist: -8, head: [8, 8, 0], armR: [-104, -6, 14, 2], armL: [58, 10, -10, 70], legR: [54, 52, 14], legL: [-48, 14, 12], aimR: [0.1, 0.9, 0.43, 0.9, -0.24, 0.36] }),
  iaiEnd: foxPose({ pitch: -4, bend: -10, twist: -52, head: [6, 46, 0], armR: [-134, -30, 66, 0], armL: [60, 10, -14, 60], legR: [50, 44, 14], legL: [-48, 12, 14], aimR: [0.72, -0.2, 0.66, 0.3, 0.92, -0.05] }),
  /** 燕返：刀还没停，翻腕从右上折回来往左下斩 */
  returnHit: foxPose({ pitch: -10, bend: 6, twist: 6, head: [12, -6, 0], armR: [-104, 12, 4, 6], armL: [40, 0, -44, 20], legR: [40, 46, 12], legL: [-20, 36, 12], aimR: [-0.04, 0.97, 0.2, -0.8, -0.08, -0.6] }),
  returnEnd: foxPose({ pitch: -14, bend: 18, twist: 60, head: [20, -50, 0], armR: [-56, 60, -26, 26], armL: [42, 0, -62, 10], legR: [54, 56, 14], legL: [-46, 22, 14], aimR: [-0.9, 0.06, -0.3, -0.1, -0.9, 0.2] }),
  /** 平突：弓步，手臂、刀、肩膀一条直线扎出去 */
  pokeWind: foxPose({ pitch: -8, bend: 8, twist: -40, head: [8, 36, 0], armR: [10, 20, 24, 112], armL: [-70, -20, -20, 20], legR: [-18, 40, 14], legL: [44, 52, 14], aimR: [-0.06, 0.96, 0.26, 0.9, 0, 0.4] }),
  pokeHit: foxPose({ pitch: -18, bend: 2, twist: 34, head: [18, -30, 0], armR: [-112, 26, 0, 0], armL: [46, 0, -52, 10], legR: [66, 66, 12], legL: [-54, 6, 12], aimR: [0.02, 0.93, 0.36, 0.9, 0, 0.4], ears: 0.4 }),
  /** 仰身让过杖尾 */
  leanBack: foxPose({ pitch: 26, bend: -22, twist: -18, head: [-4, 14, 0], armR: [-20, -10, 62, 16], armL: [-60, 0, -50, 20], legR: [34, 50, 14], legL: [16, 62, 14], aimR: [0.88, 0.1, -0.4, 0.3, 0.1, 0.9] }),
  // ── 连格蛛腿：四下四个架法 ──
  guardRight: foxPose({ pitch: -10, bend: 10, twist: -26, head: [12, 24, 0], armR: [-78, -6, 30, 74], armL: [-40, 0, -30, 70], legR: [-16, 40, 14], legL: [44, 56, 14], aimR: [0.3, 0.32, 0.9, 0.9, 0.3, -0.3] }),
  guardLeft: foxPose({ pitch: -12, bend: 14, twist: 34, head: [26, -30, 0], armR: [-98, 46, -16, 66], armL: [24, 0, -46, 30], legR: [40, 58, 14], legL: [-22, 40, 14], aimR: [-0.4, 0.38, -0.84, -0.9, 0.2, 0.4] }),
  guardHigh: foxPose({ pitch: -4, bend: 4, twist: 4, head: [16, -4, 0], armR: [-112, -64, 0, 12], armL: [-96, 40, 10, 50], legR: [40, 80, 18], legL: [22, 76, 18], aimR: [-0.92, 0.24, 0.3, 0.1, 0.2, 0.97] }),
  guardLow: foxPose({ pitch: -14, bend: 18, twist: -20, head: [24, 18, 0], armR: [-27, -37, -1, 80], armL: [-30, 0, -46, 40], legR: [-26, 44, 16], legL: [52, 72, 16], aimR: [-0.62, 0.66, -0.2, 0.4, 0.6, 0.6] }),
  // ── 翻过头顶，落在背后 ──
  vault: foxPose({ ground: 0, pitch: -24, bend: 10, twist: -10, head: [30, 8, 0], armR: [-20, 0, 54, 20], armL: [-150, 0, -20, 20], legR: [96, 108, 8], legL: [-30, 10, 8], aimR: [0.7, -0.6, 0.3, 0.2, 0.5, 0.8], ears: 0.3 }),
  flip: foxPose({ ground: 0, pitch: -180, bend: 34, twist: -10, head: [-20, 10, 0], armR: [-40, 0, 58, 16], armL: [-50, 0, -56, 30], legR: [92, 104, 8], legL: [74, 112, 8], aimR: [0.8, 0.5, 0.2, 0.2, -0.4, 0.8], ears: 0.8 }),
  land: foxPose({ pitch: -30, bend: 34, twist: 30, head: [40, -26, 0], armR: [-40, 60, -20, 50], armL: [40, 0, -60, 10], legR: [66, 104, 16], legL: [10, 84, 16], aimR: [-0.86, 0.1, 0.1, 0.1, 0.9, 0.2] }),
  backHit: foxPose({ pitch: -12, bend: 6, twist: -10, head: [14, 10, 0], armR: [-92, -6, 20, 4], armL: [36, 0, -60, 12], legR: [54, 58, 16], legL: [-40, 28, 16], aimR: [0.12, 0.95, 0.28, 0.95, -0.12, 0.22] }),
  backEnd: foxPose({ pitch: -12, bend: 2, twist: -62, head: [14, 54, 0], armR: [-74, -30, 82, 2], armL: [30, 0, -70, 10], legR: [62, 58, 16], legL: [-52, 16, 16], aimR: [0.92, -0.36, 0.16, 0.36, 0.9, 0] }),
  // ── 挨那一掌 ──
  /** 打在肚子上：人折成一团，手脚甩在前面 */
  gut: foxPose({ ground: 0, lift: 0.1, pitch: 14, bend: 42, twist: 8, head: [26, -14, 12], armR: [-66, 0, 48, 6], armL: [-80, 0, -52, 8], legR: [62, 8, 14], legL: [36, 34, 12], aimR: [0.8, 0.5, -0.2, 0.1, -0.5, -0.85], ears: 1 }),
  /** 往后翻着飞 */
  flung: foxPose({ ground: 0, pitch: 70, bend: 4, twist: 18, head: [6, 10, 12], armR: [-120, 0, 72, 10], armL: [-90, 0, -78, 12], legR: [30, 60, 14], legL: [62, 40, 14], aimR: [0.9, 0.3, 0.3, 0, 0.2, -0.95], ears: 0.8 }),
  /** 插刀刹停：刀钉在身前，一手撑地 */
  brake: foxPose({ pitch: -26, bend: 30, twist: -14, head: [46, 10, 0], armR: [-62, 6, 6, 4], armL: [-34, 0, -42, 8], legR: [78, 118, 20], legL: [-16, 62, 20], aimR: [0.04, 0.5, -0.86, 0, -0.86, -0.5], ears: 0.7 }),
  // ── 被柱子顶上天，借势跳劈 ──
  tossed: foxPose({ ground: 0, pitch: -16, bend: 26, twist: 14, head: [40, -24, 8], armR: [14, 0, 84, 24], armL: [26, 0, -88, 30], legR: [34, 66, 16], legL: [-14, 54, 16], aimR: [0.8, 0.1, -0.5, 0, -0.5, -0.8], ears: 1 }),
  chopWind: foxPose({ ground: 0, pitch: 8, bend: -26, twist: -4, head: [10, 4, 0], armR: [-184, 0, 4, 52], armL: [-176, -4, -4, 58], legR: [70, 104, 10], legL: [22, 96, 10], aimR: [0.04, -0.9, 0.42, 0, 0.42, 0.9], ears: 0.4 }),
  chopHit: foxPose({ ground: 0, pitch: -14, bend: 14, twist: 0, head: [6, 0, 0], armR: [-106, 2, -2, 8], armL: [-104, -8, 6, 14], legR: [52, 84, 10], legL: [10, 74, 10], aimR: [0, 0.98, 0.18, 0, 0.18, -0.98] }),
  /** 刀被弹回来，整条手臂震麻 */
  recoil: foxPose({ ground: 0, pitch: 16, bend: -12, twist: -30, head: [-2, 26, 0], armR: [-150, -10, 40, 20], armL: [-40, 0, -58, 20], legR: [44, 50, 12], legL: [22, 60, 12], aimR: [0.62, -0.3, 0.72, 0.3, 0.9, 0.1], ears: 0.6 }),
  /** 眼睛顺着紫线往左后方溜过去，看懂了，压低身子要走 */
  realizeLook: foxPose({ pitch: -8, bend: 10, twist: 4, head: [16, 8, 4], armR: [-16, 0, 30, 20], armL: [-10, 0, -26, 30], legR: [36, 58, 14], legL: [-6, 50, 14], aimR: [0.4, 0.7, -0.6, 0.2, -0.6, -0.75], ears: 0 }),
  realizeTurn: foxPose({ pitch: -14, bend: 14, twist: 30, head: [30, 10, 6], armR: [-46, 56, -16, 60], armL: [20, 0, -44, 16], legR: [56, 84, 14], legL: [-10, 60, 14], aimR: [-0.8, -0.3, -0.4, 0.1, -0.8, 0.5], ears: 0.2 }),
  // ── 三根柱子三种碎法 ──
  /** 一闪：贴着地冲过去，横着一刀，人停在柱子后头 */
  dashWind: foxPose({ pitch: -34, bend: 22, twist: 54, head: [44, -46, 0], armR: [-60, 58, -26, 34], armL: [40, 0, -60, 14], legR: [76, 76, 10], legL: [-52, 18, 10], aimR: [-0.9, -0.36, -0.1, 0.3, -0.9, 0], ears: 0.6 }),
  dashEnd: foxPose({ pitch: -30, bend: 14, twist: -56, head: [36, 48, 0], armR: [-36, -24, 88, 0], armL: [-60, 0, -30, 40], legR: [82, 72, 14], legL: [-62, 6, 14], aimR: [0.86, -0.5, 0.06, 0.5, 0.86, 0], ears: 0.6 }),
  /** 蹬着半截柱子折回来 */
  kick: foxPose({ ground: 0, pitch: -8, bend: 24, twist: 24, head: [20, -20, 0], armR: [20, 0, 40, 40], armL: [-60, 0, -40, 40], legR: [104, 112, 6], legL: [86, 118, 6], aimR: [0.4, -0.86, 0.1, 0, 0, -1] }),
  /** 突刺：人横成一条线，刀在最前头。身子和脸往左翻（镜头在她左下方），右臂贴着头的那一侧伸直，袖子才不会垂到脸前 */
  thrust: foxPose({ ground: 0, pitch: -78, bend: -4, twist: 22, head: [26, 48, 0], armR: [-176, 0, -20, 0], armL: [30, 0, -16, 8], legR: [-14, 10, 5], legL: [4, 40, 5], aimR: [-0.04, 0.02, 1, 0, 0.98, 0], ears: 1 }),
  /** 十字刀气：刹住、一挑、一劈 */
  waveWind: foxPose({ pitch: -24, bend: 30, twist: -46, head: [32, 40, 0], armR: [36, 0, 40, 10], armL: [-60, 0, -36, 20], legR: [-30, 40, 16], legL: [70, 100, 16], aimR: [0.5, -0.8, -0.34, 0.1, -0.5, -0.9], ears: 0.5 }),
  waveUp: foxPose({ pitch: -6, bend: -12, twist: -20, head: [8, 16, 0], armR: [-159, -4, -50, 14], armL: [40, 0, -54, 12], legR: [50, 56, 14], legL: [-42, 24, 14], aimR: [0.55, -0.25, 0.8, 0.1, 0.9, 0.2] }),
  waveDown: foxPose({ pitch: -24, bend: 28, twist: -30, head: [30, 28, 0], armR: [-50, -10, 40, 4], armL: [30, 0, -60, 12], legR: [62, 72, 14], legL: [-44, 24, 14], aimR: [0.6, 0.56, -0.56, 0.2, -0.7, -0.6] }),
  // ── 箭雨里往上跳 ──
  crouch: foxPose({ pitch: -20, bend: 30, twist: -16, head: [52, 14, 0], armR: [44, 0, 34, 20], armL: [50, 0, -36, 14], legR: [70, 112, 14], legL: [36, 104, 14], aimR: [0.5, -0.8, -0.1, 0, 0.1, -1], ears: 0.5 }),
  /** 蹬出去：一条腿蹬直，人拉成一条线 */
  spring: foxPose({ ground: 0, pitch: -14, bend: -6, twist: -20, head: [30, 10, 0], armR: [30, 0, 30, 10], armL: [-84, 0, -74, 16], legR: [86, 104, 8], legL: [-22, 6, 8], aimR: [0.36, -0.82, -0.4, 0, 0.4, -0.9], ears: 0.8 }),
  springL: foxPose({ ground: 0, pitch: -16, bend: -4, twist: 26, head: [30, -20, 0], armR: [-60, 10, 30, 30], armL: [40, 0, -50, 16], legR: [-20, 8, 8], legL: [90, 108, 8], aimR: [0.6, 0.1, 0.8, 0.5, 0.7, -0.4], ears: 0.8 }),
  step: foxPose({ ground: 0, pitch: -16, bend: 28, twist: 0, head: [56, -14, 0], armR: [30, 0, 56, 16], armL: [24, 0, -60, 16], legR: [80, 116, 12], legL: [62, 108, 12], aimR: [0.7, -0.6, 0.2, 0, 0.3, 0.9], ears: 0.7 }),
  /** 半空拧身 */
  corkscrew: foxPose({ ground: 0, pitch: -36, bend: 8, twist: 40, head: [40, -30, 0], armR: [-70, -10, 84, 0], armL: [-60, 0, -80, 6], legR: [18, 34, 10], legL: [-16, 60, 10], aimR: [0.98, 0.16, 0.1, 0.16, -0.98, 0] }),
  /** 半空里顺手把一颗小陨石横着切开 */
  airCut: foxPose({ ground: 0, pitch: -22, bend: 10, twist: -52, head: [24, 40, 0], armR: [-80, -20, 84, 0], armL: [30, 0, -66, 14], legR: [64, 96, 12], legL: [-34, 30, 12], aimR: [0.94, -0.3, 0.14, 0.3, 0.94, 0], ears: 0.8 }),
  // ── 从天上劈落 ──
  /** 右手把刀高高举到身侧后上方，左臂往外张开、人往后拉满弓：两只手都举到头顶会被头挡住，左手伸在前面又挡脸 */
  skyWind: foxPose({ ground: 0, pitch: 4, bend: -18, twist: -12, head: [22, 10, 0], armR: [-149, 0, -66, 8], armL: [63, -14, -64, 30], legR: [38, 82, 12], legL: [-26, 60, 12], aimR: [0.5, -0.4, 0.77, 0.1, 0.9, 0.42], ears: 0.4 }),
  skyDrop: foxPose({ ground: 0, pitch: -40, bend: -10, twist: 0, head: [42, 0, 0], armR: [-200, 0, 2, 30], armL: [-194, -4, -2, 36], legR: [20, 70, 8], legL: [-20, 60, 8], aimR: [0, -0.7, 0.72, 0, 0.72, 0.7], ears: 1 }),
  skyHit: foxPose({ ground: 0, pitch: -34, bend: 20, twist: 0, head: [30, 0, 0], armR: [-92, 2, -2, 6], armL: [-90, -8, 6, 12], legR: [46, 80, 10], legL: [0, 70, 10], aimR: [0, 0.96, -0.1, 0, -0.1, -0.96], ears: 1 }),
  skyEnd: foxPose({ ground: 0, pitch: -48, bend: 36, twist: 4, head: [46, 0, 0], armR: [-40, 4, -4, 4], armL: [-38, -8, 8, 10], legR: [70, 96, 12], legL: [24, 90, 12], aimR: [0.04, 0.66, -0.75, 0, -0.75, -0.66], ears: 1 }),
  /** 压着她一路砸下去，刀架在她横着的杖上；落地以后骑在她身上往下摁 */
  press: foxPose({ ground: 0, pitch: -32, bend: 20, twist: 0, head: [34, 0, 0], armR: [-92, 6, -4, 16], armL: [-90, -10, 8, 22], legR: [84, 108, 20], legL: [50, 104, 20], aimR: [0, 0.9, 0.42, 0, 0.42, -0.9], ears: 1 }),
  pressLand: foxPose({ pitch: -20, bend: 22, twist: 0, head: [16, 0, 0], armR: [-88, 6, -4, 10], armL: [-86, -10, 8, 16], legR: [74, 96, 22], legL: [14, 84, 22], aimR: [-0.24, 0.86, 0.45, 0.12, 0.44, -0.89], ears: 0.6 }),
  // ── 砍空 ──
  hollowWind: foxPose({ pitch: -20, bend: 20, twist: 62, head: [26, -54, 0], armR: [-64, 62, -30, 36], armL: [30, 0, -50, 16], legR: [60, 80, 14], legL: [-40, 34, 14], aimR: [-0.94, -0.3, 0.12, 0.3, -0.94, 0] }),
  hollowHit: foxPose({ pitch: -20, bend: 10, twist: 0, head: [20, 0, 0], armR: [-80, 0, 10, 2], armL: [36, 0, -60, 12], legR: [66, 66, 14], legL: [-48, 20, 14], aimR: [0, 0.99, 0.04, 0.99, 0, 0] }),
  hollowEnd: foxPose({ pitch: -10, bend: 4, twist: -64, head: [10, 40, 0], armR: [-70, -34, 92, 0], armL: [20, 0, -74, 10], legR: [54, 48, 14], legL: [-46, 14, 14], aimR: [0.86, -0.5, 0.06, 0.5, 0.86, 0] }),
  /** 人没了：刀还横着，左右看 */
  lost: foxPose({ bend: 8, twist: -20, head: [4, -18, 6], armR: [-30, -10, 40, 14], armL: [8, 0, -26, 20], legR: [22, 24, 10], legL: [-22, 14, 10], aimR: [0.7, 0.4, -0.58, 0.2, -0.5, -0.8] }),
} as const satisfies Record<string, FoxPose>;
export type MoveName = keyof typeof moves;

/** 上身用 pose 的、腿照 legs 跑：边跑边出刀不停步 */
export const upperBody = (legs: (t: number) => FoxPose, pose: FoxPose) => (t: number): FoxPose => {
  const p = legs(t);
  return { ...pose, ground: p.ground, lift: p.lift, legR: p.legR, legL: p.legL };
};
/** 抡刀挡箭：刀在身前上方转成一个圆 */
export const whirl = (from: number, turnsPerSec: number) => (t: number): FoxPose => {
  const a = (t - from) * turnsPerSec * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sway = Math.sin(a) * 10;
  const aimR: Aim = [c * 0.94, 0.3, s * 0.94, -s, 0, c];
  return foxPose({ pitch: -8, bend: -6, twist: sway * 0.8, head: [26, -sway * 0.6, 0], armR: [-122 + sway, 6, 12 - c * 8, 30], armL: [24, 0, -52, 18], legR: [48, 62, 16], legL: [-34, 34, 16], aimR, ears: 0.6 });
};
