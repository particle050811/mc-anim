// 核对-爆山级破坏 视图表（纯数据，段.ts 也读）：在古城4x 真实场景里验证第 7 条五大核心升级——
// ① 迫击炮爆山级炸地（兼验尖啸体硬保护区与坑沿压斜方块）；② 强者撞穿古城整面厚墙；
// ③ 监守者灾变砸地 + 音爆贯通巨沟（兼验跨段持续留痕）；④ 超高速火箭跳 + 爆发冲刺（破风锥、速度流线、动能缎带、定向推冲气环、高速残影）。
import type { Cam } from '@engine/core/机位.ts';
import { sequenceViews } from '@engine/段/核对段.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';

export type ShowcaseKind = 'mortarBig' | 'wallBreach' | 'wardenSonic' | 'highSpeed';
export type View = {
  name: string;
  note: string;
  kind: ShowcaseKind;
  length: number;
  key: number;
  keyLabel: string;
  cam: Cam;
};

/** 场子地面高度（场景 z，游戏 y = -51） */
export const arenaFloorZ = -1;

/** 场景 1：迫击炮爆山级炸地（故意紧挨第三声尖啸体 [-855,-51,227] 3.8 格，直观验硬保护区） */
export const mortarAt = G4(-856.5, -50.6, 223.5);

/** 场景 2：古城 4 格厚 × 16 格高实心深板岩高墙（x -821~-818、z 248、y -51~-36，东西两面全空零遮挡） */
export const breachAt = G4(-819.5, -46.8, 248.0);
export const breachDir: readonly [number, number, number] = [1, 0, 0];

/** 场景 3：监守者灾变砸地 + 音爆贯通巨沟（场子北半边开阔带） */
export const slamAt = G4(-853.5, -51, 218.5);
export const boomTargetAt = G4(-886.5, -49.5, 218.5);

/** 场景 4：超高速火箭跳（刘心忠）+ 冰青破风冲刺（李樱） */
export const rocketStart = G4(-854.0, -51, 220.5);
export const dashStart = G4(-857.0, -51, 225.0);

export const views: readonly View[] = [
  {
    name: '① 迫击炮爆山级炸地',
    note: '半径 5.6 格巨坑 + 成片连体飞石 + 大碎块金色亮线 + 坑沿压斜翘块；距第三声尖啸体 3.8 格，硬保护零损伤',
    kind: 'mortarBig',
    length: 2.5,
    key: 0.4,
    keyLabel: '炸',
    cam: { pos: G4(-864.5, -43.2, 235.5), tgt: G4(-856.2, -50.3, 224.2), lens: 17 },
  },
  {
    name: '② 强者撞穿古城厚墙',
    note: '38 m/s 撞穿 4 格厚 × 16 格高古城深板岩巨墙：宽 6.8×高 5.8 格锯齿贯穿大洞 + 成片飞石喷涌 + 洞口压斜翘块 + 破风锥残影',
    kind: 'wallBreach',
    length: 2.2,
    key: 0.45,
    keyLabel: '破墙',
    cam: { pos: G4(-804.5, -45.5, 255.0), tgt: G4(-818.5, -46.8, 248.0), lens: 18 },
  },
  {
    name: '③ 监守者砸地+音爆巨沟',
    note: '0.35s 半径 7.6 格灾变砸地巨坑；1.8s 音爆轰出宽 5.5～8.4 格长 35 米贯通巨沟，前后留痕跨拍永久留存',
    kind: 'wardenSonic',
    length: 3.6,
    key: 1.8,
    keyLabel: '音爆',
    cam: { pos: G4(-858.5, -37.2, 238.5), tgt: G4(-867.0, -50.2, 218.5), lens: 15 },
  },
  {
    name: '④ 超高速火箭跳+爆发冲刺',
    note: '0.35s 脚下爆山级起爆 + 3 层定向推冲气环 → 76 m/s 火箭跳 + 64 m/s 冰青破风锥、速度流线、动能缎带、5 槽残影',
    kind: 'highSpeed',
    length: 1.8,
    key: 0.35,
    keyLabel: '起爆',
    cam: { pos: G4(-864.5, -43.0, 236.5), tgt: G4(-867.0, -47.2, 221.5), lens: 18 },
  },
];

export const timeline = sequenceViews(views);
