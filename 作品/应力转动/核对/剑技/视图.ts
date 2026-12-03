// 核对-剑技 的视图表（纯数据，段.ts 也读）：李樱拔刀剑剑技一招一个镜头接在时间上，视图内秒（τ）就是那一招的钟（招式.ts 按它写）。
// 地点在古城4x 场子（篇/古城寻卷/借刀/地点.ts 的 arena）：场子北边 z 215～220 一条东西向的空地，北面 z 206～214 是大道的墙（z 210 那道中墙 5～6 格高）。
// 机位是场景坐标的 Cam（G4 换算，Z 朝上），lens 是 36mm 画幅焦距；打击镜头 14～16mm、离人 3～5 米（记忆 fight-choreography.md「机位、剪辑」）。
import type { Cam } from '@engine/core/机位.ts';
import { sequenceViews } from '@engine/段/核对段.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';

export type View = { key: ViewKey; name: string; note: string; length: number; cam: Cam };
export type ViewKey = 'slash' | 'combo' | 'drive' | 'rapid' | 'swords' | 'jcA' | 'jcB';

export const views: readonly View[] = [
  {
    key: 'slash',
    name: '① 斩击弧·横斩',
    note: '一刀横斩，弧照刀尖扫过的三点定；0.3 秒出手',
    length: 1.2,
    cam: { pos: G4(-884.1, -48.3, 216.0), tgt: G4(-887.4, -48.9, 218.6), lens: 16 },
  },
  {
    key: 'combo',
    name: '② 斩击弧·三连',
    note: '横斩、上撩、下劈，弧一道比一道淡（1、0.75、0.55）',
    length: 1.5,
    cam: { pos: G4(-883.6, -48.0, 215.6), tgt: G4(-887.4, -48.9, 218.6), lens: 16 },
  },
  {
    key: 'drive',
    name: '③ 刀气·切墙',
    note: '横斩甩出刀气（40 格/秒、仰 14°、roll −22°），切过大道南矮墙（z 213）和 5～6 格高的中墙（z 210，x −867～−854）：切口线、碎渣，切线上面那截滑下来掉地上',
    length: 2.6,
    cam: { pos: G4(-869.5, -44.5, 221.0), tgt: G4(-860.5, -47.2, 211.0), lens: 18 },
  },
  {
    key: 'rapid',
    name: '④ 迅冲斩',
    note: '120 米/秒从西往东穿过监守者（21 格 0.18 秒），身后一条悬着的直线斩痕停 0.22 秒，再从起点到终点一串斩开炸开；残影',
    length: 1.6,
    // 西南角斜着看（场子南边 x −882～−872、z 222～227 有一截 6 格高的墙，从正南看会挡住东半截）
    cam: { pos: G4(-894.0, -47.2, 224.6), tgt: G4(-887.5, -48.9, 217.5), lens: 16 },
  },
  {
    key: 'swords',
    name: '⑤ 幻影剑',
    note: '急袭幻剑阵 8 把：身后一对对展开（0.035 秒一把），0.55 秒一齐射出（60 格/秒），扎在监守者身上，0.35 秒后一把把炸开',
    length: 2.0,
    cam: { pos: G4(-887.0, -46.4, 227.2), tgt: G4(-886.3, -48.2, 217.5), lens: 16 },
  },
  {
    key: 'jcA',
    name: '⑥ 次元斩·甲（拔刀剑原样）',
    note: '0.4 秒起：监守者那团空间压暗压蓝（减色球、脉冲波、风月牙），44 道斩线一道道划出来悬着；1.2 秒收刀「咔」：全部白一下、裂开分开，球塌掉，补 4 道斩击环，炸',
    length: 2.2,
    cam: { pos: G4(-893.8, -47.0, 222.6), tgt: G4(-883.0, -48.2, 217.5), lens: 16 },
  },
  {
    key: 'jcB',
    name: '⑦ 次元斩·乙（夜幕·维吉尔式）',
    note: '0.4 秒起：斩线一闪一灭（2 道/刻）；1.2 秒收刀「咔」：黑白反色两帧，监守者那块画面裂成碎片，停 0.4 秒散开，后炸',
    length: 2.4,
    cam: { pos: G4(-893.8, -47.0, 222.6), tgt: G4(-883.0, -48.2, 217.5), lens: 16 },
  },
];

export const timeline = sequenceViews(views);
