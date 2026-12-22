// 核对-基地 的机位：一秒一个。坐标照游戏（x 东、y 上、z 南），画面里换成场景坐标。白天、傍晚、屋里三种光。
import type { Vec3 } from '@engine/段/核对段.ts';

export const aspect = { width: 1920, height: 1080 } as const;
export type Mood = 'day' | 'dusk' | 'indoor' | 'night';
export type View = { name: string; eye: Vec3; at: Vec3; fov: number; mood: Mood };

export const views: readonly View[] = [
  // 外景
  { name: '湖上正对大鸟居', eye: [0.5, 9, 112], at: [0.5, 20, 0], fov: 40, mood: 'day' },
  { name: '西南高处看全貌', eye: [-70, 70, 66], at: [0, 19, -26], fov: 46, mood: 'day' },
  { name: '傍晚的湖面', eye: [-26, 6, 92], at: [2, 18, 0], fov: 46, mood: 'dusk' },
  { name: '栈桥上看机房正门', eye: [8, 8.4, 45], at: [0, 9.5, 10], fov: 60, mood: 'day' },
  { name: '崖顶庭院和尖啸方尖碑', eye: [-17, 31, 16], at: [2, 26, -16], fov: 56, mood: 'day' },
  { name: '本殿前望湖', eye: [-6, 27, -20], at: [4, 21, 24], fov: 62, mood: 'day' },
  { name: '住处和温室', eye: [-12, 33, -4], at: [-30, 23, -22], fov: 64, mood: 'day' },
  { name: '锻冶场、土藏、三重塔', eye: [8, 33, 4], at: [28, 25, -16], fov: 66, mood: 'day' },
  { name: '小木屋', eye: [38, 12, 40], at: [54, 4, 16], fov: 60, mood: 'day' },
  { name: '水车坊', eye: [-22, 11, 40], at: [-40, 5, 14], fov: 62, mood: 'day' },
  // 祭坛庭
  { name: '祭坛庭', eye: [0.5, 57, -36], at: [0.5, 27, -73], fov: 60, mood: 'day' },
  { name: '祭坛庭东侧', eye: [9, 35, -61], at: [19, 31, -71], fov: 74, mood: 'day' },
  { name: '祭坛庭西侧', eye: [-9, 35, -61], at: [-19, 31, -71], fov: 74, mood: 'day' },
  { name: '祭坛庭北侧', eye: [0.5, 36, -77], at: [0.5, 31, -91], fov: 80, mood: 'day' },
  { name: '夜里的安息祭坛', eye: [-8, 35, -55], at: [2, 31, -74], fov: 66, mood: 'night' },
  // 机房
  { name: '机房全景', eye: [0.5, 17.6, 5.2], at: [0.5, 8, -14], fov: 72, mood: 'indoor' },
  { name: '聚变堆正面', eye: [0.5, 10.6, 5.4], at: [0.5, 9.2, -2], fov: 70, mood: 'indoor' },
  { name: '聚变堆和控制台', eye: [7.4, 10.5, 4.2], at: [0, 8.8, -3], fov: 64, mood: 'indoor' },
  { name: '控制台近看', eye: [4.6, 8.9, -3.6], at: [4.4, 8, -9], fov: 62, mood: 'indoor' },
  { name: '控制器、装配矩阵和合成处理单元', eye: [7.6, 14.4, -5.4], at: [-4.5, 8, -16.5], fov: 72, mood: 'indoor' },
  { name: '有机灌注器架', eye: [-8.4, 8.2, -0.5], at: [-20, 8.1, -0.9], fov: 70, mood: 'indoor' },
  { name: '收集器墙和终焉工作台', eye: [3.4, 11.8, -14.4], at: [-0.6, 8.6, -20], fov: 70, mood: 'indoor' },
  { name: '收集器墙背后', eye: [9, 11, -26.4], at: [-3, 9.5, -22.6], fov: 72, mood: 'indoor' },
  { name: '模拟室架和压缩机背面', eye: [10.6, 9.2, -7.6], at: [21, 7.8, -8.6], fov: 72, mood: 'indoor' },
  { name: '抽屉仓储', eye: [-22.4, 9.5, -7], at: [-13, 7, -16], fov: 76, mood: 'indoor' },
  { name: '夹层西：通用机械', eye: [-11, 16, -3], at: [-21.5, 14.3, 4], fov: 72, mood: 'indoor' },
  { name: '夹层东：热力、末影接口、工业先锋', eye: [10.4, 15.4, 3.6], at: [22, 14, -8], fov: 72, mood: 'indoor' },
];
