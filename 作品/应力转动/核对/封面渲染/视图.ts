// 核对-封面渲染 的视图表（纯数据，段.ts 也读）：一秒一个候选构图。照 AI 封面（预览/1206-0515-古城发布版-封面标题开头结尾/18 号，「借过一下」梗）摆：
// 李樱在画面右边侧身朝右站着、右臂往身后伸、刀尖朝左（刚从右往左扫完），监守者在他身后挨次元斩。地点在古城4x（坐标 G4 换算，场景 Z 朝上、北 = +Y）。
// 机位按李樱摆（rig）：从他右侧往身前转 around 度、隔 dist 格、离地 height 格看他，镜头再往左偏到他落在画面横向 screenX 处（lens 是 36mm 画幅横向焦距）。
// 监守者按画面摆：从李樱往画面左边挪 left 格、再往镜头前方深 deeper 格，脸朝镜头。特效的时刻都相对「咔」（负 = 咔之前），见 画面.tsx。
import { lensToFov, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';

/** 监守者的样子：原版吼叫（库/生物/监守者招式.ts 的 wardenRoar，默认加大 1.4 倍）放到第几秒、头再往下压几度（原版吼叫头往后仰 32.5°）、触须和心跳亮几成 */
export type WardenLook = { roar: number; headPitch?: number; tendril?: number; heartbeat?: number };

export type CoverView = {
  name: string;
  cam: Cam;
  /** 李樱：脚底、整体朝向（骨架 yaw：0 朝北、90 朝西）；姿势、刀向见 姿势.ts */
  li: { foot: V3; yaw: number };
  /** 监守者：脚底、朝向（实体 yaw：0 朝南、90 朝东） */
  warden: { foot: V3; yaw: number } & WardenLook;
  /** 次元斩甲：球半径、取哪一刻、减色那几层的透明度乘多少（原样 1：监守者在球里几乎全黑）、斩线几道（默认 44）、咔以后闪光片的透明度乘多少；off 只留半径给斩击环用 */
  jc: { radius: number; at: number; subtract: number; lines?: number; off?: boolean; flareGain?: number };
  /** 「绝」的斩击环：各道起扫后第几秒（几道就几个数），亮度再乘 ringGain；不给不画 */
  rings?: readonly number[];
  ringGain?: number;
  /** 绕着监守者的一圈刀光漩涡（几道近乎水平的月牙，照 AI 封面那团漩涡）：几道、半径从几到几、平面绕视线倾几度（正 = 画面右边低）、每道扫几度、起扫后第几秒、亮度、弧带宽占半径几成 */
  vortex?: { arcs: number; radius: readonly [number, number]; tilt: number; sweep: number; age: number; gain: number; band: number };
  /** 监守者脚下崩起的碎块（方块崩碎的飞溅，不留坑）：崩起后第几秒、几块、圈的内外半径、碎块边长范围、初速、往镜头反方向多推几格/秒、
   *  圈心从监守者脚下往镜头反方向挪几格（这两样都是别让碎块飞到李樱跟前挡人）、尘多少 */
  debris?: { at: number; count: number; ring: number; radius: number; size: readonly [number, number]; speed: number; away: number; back: number; dust?: number };
};

const D2R = Math.PI / 180;
const ASPECT = 16 / 9;

type Rig = {
  name: string;
  /** 李樱脚底、朝向（骨架 yaw） */
  foot: V3;
  yaw: number;
  /** 机位：0 = 正对他右侧，正 = 往他身前转 */
  around: number;
  dist: number;
  height: number;
  lens: number;
  /** 他落在画面横向几成处（0 左、1 右） */
  screenX: number;
  /** 镜头仰角（度，正 = 往上看） */
  tilt: number;
  warden: { left: number; deeper: number } & WardenLook;
} & Omit<CoverView, 'name' | 'cam' | 'li' | 'warden'>;

const rig = ({ name, foot, yaw: liYaw, around, dist, height, lens, screenX, tilt, warden, ...rest }: Rig): CoverView => {
  const yaw = liYaw * D2R;
  const forward = [-Math.sin(yaw), Math.cos(yaw)] as const;
  const right = [Math.cos(yaw), Math.sin(yaw)] as const;
  const a = around * D2R;
  const out = [Math.cos(a) * right[0] + Math.sin(a) * forward[0], Math.cos(a) * right[1] + Math.sin(a) * forward[1]] as const;
  const pos: V3 = [foot[0] + out[0] * dist, foot[1] + out[1] * dist, foot[2] + height];
  // 镜头水平朝向：从镜头看他的方向往左转，让他落在 screenX
  const hfov = 2 * Math.atan(Math.tan((lensToFov(lens, ASPECT) * D2R) / 2) * ASPECT);
  const off = Math.atan((2 * screenX - 1) * Math.tan(hfov / 2));
  const look = Math.atan2(-out[1], -out[0]) + off;
  const dir = [Math.cos(look), Math.sin(look)] as const;
  const tgt: V3 = [pos[0] + dir[0] * 10, pos[1] + dir[1] * 10, pos[2] + 10 * Math.tan(tilt * D2R)];
  // 监守者：画面左 = (−dir.y, dir.x)，深 = dir
  const { left, deeper, ...looks } = warden;
  const w: V3 = [foot[0] - dir[1] * left + dir[0] * deeper, foot[1] + dir[0] * left + dir[1] * deeper, foot[2]];
  const face = Math.atan2(pos[0] - w[0], -(pos[1] - w[1])) / D2R;
  return { name, cam: { pos, tgt, lens }, li: { foot, yaw: liYaw }, warden: { ...looks, foot: w, yaw: face }, ...rest };
};

// 西巷（x −934、z 219.5 一带，往东看）：右手边是南边那排墙，远处是拱墙那几道拱门，监守者站在巷子北半边
const alleyEast = { foot: G4(-934, -51, 219.5), yaw: 157, around: 8, dist: 4, height: 0.85, lens: 24, screenX: 0.72, tilt: 6 } as const;
// 吼叫 1.0 秒：两臂举过头张成 V；原版这时头往后仰，压回 32° 让脸朝前
const wardenLook = { roar: 1.0, headPitch: 32, heartbeat: 1, tendril: 0.9 } as const;
const behind = { left: 2.6, deeper: 0.9 } as const;
const debris = { at: 0.2, count: 30, ring: 0.5, radius: 1.7, size: [0.14, 0.38], speed: 5.5, away: 2.5, back: 0.9, dust: 0.8 } as const;
const jc = { radius: 2.0, at: -0.02, subtract: 0.08, lines: 26 } as const;
const cam = { height: 1.0, tilt: 5, screenX: 0.73 } as const;

export const views: readonly CoverView[] = [
  // 候选一：次元斩攒满（球、26 道斩线）、「绝」三道斩击环刚扫完、脚下崩起碎块
  rig({ name: '一 次元斩攒满', ...alleyEast, ...cam, warden: { ...behind, ...wardenLook }, jc, rings: [0.08, 0.1, 0.12], ringGain: 0.7, debris }),
  // 候选二：球和斩线照旧，斩击环换成绕着监守者的一圈刀光漩涡（照 AI 封面那团漩涡）
  rig({ name: '二 刀光漩涡', ...alleyEast, ...cam, warden: { ...behind, ...wardenLook }, jc: { ...jc, lines: 20 }, vortex: { arcs: 5, radius: [1.5, 2.2], tilt: 12, sweep: 240, age: 0.06, gain: 0.75, band: 0.2 }, debris }),
  // 候选三：咔那一下（斩线裂开、球塌、四道斩击环、碎块崩得多），闪光片压到三成，免得一团白把监守者盖没
  rig({ name: '三 咔', ...alleyEast, ...cam, warden: { ...behind, ...wardenLook }, jc: { ...jc, at: 0.07, flareGain: 0.3 }, rings: [0.05, 0.08, 0.11, 0.14], ringGain: 0.85, debris: { ...debris, at: 0.25, count: 50 } }),
  // 对照：候选一去掉全部特效（看人、监守者、背景本来的样子）
  rig({ name: '四 不加特效', ...alleyEast, ...cam, warden: { ...behind, ...wardenLook }, jc: { ...jc, off: true } }),
];
