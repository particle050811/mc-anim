// 视图表（纯数据，段.ts 也读）：几个镜头接在时间上，段内秒就是方块崩碎计划的钟（例子.ts 的事件按它写，关键时刻落在各自的镜头里）。
// 机位是古城4x 的场景坐标（G4 换算，Z 朝上），lens 是 36mm 画幅的焦距（同 古城画面.tsx 的 Cam）。
// 静帧：每个例子碎之前、碎后 0.1、0.4、1.5 秒（同一个镜头连出），后面几个近景是全碎完、碎块都没了以后看洞壁。
import type { Cam } from '@engine/core/机位.ts';
import { sequenceViews } from '@engine/段/核对段.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';

export type View = { name: string; note: string; length: number; cam: Cam };

export const views: readonly View[] = [
  { name: '① 冲撞穿墙', note: '人形胶囊从南边场子往北冲过大道中墙（x −904、z 210），1.0 秒到墙；从北边场子隔着廊柱的空当看', length: 4, cam: { pos: G4(-902.6, -48.2, 200.5), tgt: G4(-903.8, -48.3, 210.5), lens: 24 } },
  { name: '② 迫击炮坑', note: '场子台子上一发迫击炮，炸点 (−879.5, −50, 228.5)、半径 2.5，5.0 秒炸；从西边场子高处看（北边有一道斜梁挡着）', length: 5.5, cam: { pos: G4(-886.5, -45.0, 228.5), tgt: G4(-879.5, -51.0, 228.5), lens: 24 } },
  { name: '③ 音爆隧道', note: '从场子往西 30 格、半径 1.5→3，10.5 秒波头到西廊中墙（x −912）', length: 5, cam: { pos: G4(-900.5, -46.5, 238.5), tgt: G4(-911.5, -48.5, 228.5), lens: 24 } },
  { name: '① 近景：洞壁', note: '从北半边廊道斜看冲出来的洞（洞口中间那条是洞西壁）', length: 1, cam: { pos: G4(-901.6, -47.6, 208.3), tgt: G4(-904.0, -47.6, 210.4), lens: 14 } },
  { name: '① 近景：洞里', note: '站在洞里往北看，左边是洞西壁', length: 1, cam: { pos: G4(-903.5, -47.9, 210.9), tgt: G4(-904.6, -48.4, 209.0), lens: 14 } },
  { name: '② 近景：坑里', note: '站在坑里看西边的坑壁和坑底', length: 1, cam: { pos: G4(-879.2, -50.6, 228.4), tgt: G4(-882.6, -51.8, 227.6), lens: 16 } },
  { name: '③ 近景：隧道里', note: '站在隧道里往西看西廊的断口', length: 1, cam: { pos: G4(-906.5, -48.3, 228.6), tgt: G4(-916.5, -48.6, 228.5), lens: 18 } },
];

export const timeline = sequenceViews(views);
