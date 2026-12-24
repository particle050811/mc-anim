// 酒狐演技核对：表情总表（正面、斜前、侧面），姿势总表（斜前、侧面），示范动作和结算舞的连帧。一秒一页（纯数据，段.ts 也读）。
import { foxFaces, type FoxFace, type FoxFaceName } from '../../角色/酒狐表情.ts';
import { foxPoses, type FoxPose, type FoxPoseName } from '../../角色/酒狐姿势.ts';
import type { FoxHold } from '../../角色/酒狐.tsx';
import { demos, type Demo } from './示范.ts';

type PoseCell = readonly [title: string, pose: FoxPose, hold: FoxHold];
/** yaw：她转过去多少度看镜头（180 正对） */
export type View =
  | { kind: 'faces'; title: string; yaw: number; faces: readonly (readonly [name: string, face: FoxFace])[]; /** 凑近看，暗底红光 */ close?: boolean }
  | { kind: 'poses'; title: string; yaw: number; poses: readonly PoseCell[] }
  | { kind: 'motion'; title: string; demo: Demo; /** 从哪边看：她正前方起往她左手边转多少度 */ side: number }
  | { kind: 'duo'; title: string; poses: readonly PoseCell[] }
  | { kind: 'angles'; title: string; rows: readonly (readonly [title: string, demo: Demo, t: number])[] }
  | { kind: 'dance'; title: string; /** 舞的哪几秒 */ secs: readonly number[]; /** 从她右前方多少度、离地多高、多远看 */ side: number; up: number; far: number };

const named = (names: readonly FoxFaceName[]) => names.map((n) => [n, foxFaces[n]] as const);
const allFaces = named(Object.keys(foxFaces) as FoxFaceName[]);
/** 往四边看、眨到一半、喘气时嘴的大小 */
const looks: readonly (readonly [string, FoxFace])[] = [
  ['看她的左边', { ...foxFaces.focus, look: [1, 0] }], ['看她的右边', { ...foxFaces.focus, look: [-1, 0] }], ['往上看', { ...foxFaces.focus, look: [0, 1] }], ['往下看', { ...foxFaces.focus, look: [0, -1] }],
  ...[0.25, 0.5, 0.75, 1].map((k) => [`眨眼 ${k}`, { ...foxFaces.calm, lidR: k, lidL: k, arc: -0.3 * k }] as const),
  ...[0.45, 0.9, 1.3].map((k) => [`喘 ${k}`, { ...foxFaces.tired, gape: k }] as const),
];
const holdOf = (n: FoxPoseName): FoxHold => (/^(dual|cross|spin|pant|kneel|rift)/.test(n) ? 'both' : /^(iai|tablet|hopBack|noto)$/.test(n) ? 'none' : 'R');
const namedPoses = (Object.keys(foxPoses) as FoxPoseName[]).map((n): PoseCell => [n, foxPoses[n], holdOf(n)]);
/** 侧翻、自转：刀和身子保持原样一起转 */
const turned = (['spin', 'dualOpen'] as const).flatMap((n) => ([[0, 0], [45, 0], [90, 0], [0, 90], [0, 180], [70, 120]] as const).map(([roll, drill]): PoseCell => [`${n} 侧翻 ${roll} 自转 ${drill}`, { ...foxPoses[n], ground: 0, lift: 0.4, roll, drill }, 'both']));
const demoOf = (part: string) => demos.find((d) => d.name.includes(part))!;
/** 动作大的那几刻：裙子盖没盖住、头发往哪飘，每一刻四个机位 */
const moments: readonly (readonly [string, Demo, number])[] = [
  ...[1.02, 1.07, 1.13, 1.2].map((t) => ['跑 26', demoOf('每秒 26 格'), t] as const),
  ...[1.03, 1.13].map((t) => ['跑 10', demoOf('每秒 10 格'), t] as const), ['急停', demoOf('急停'), 1.46], ['弓步劈到底', demoOf('跳起'), 1.36],
  ...[0.56, 0.72, 0.95, 1.2].map((t) => ['打飞', demoOf('打飞'), t] as const),
  ...[0.64, 0.74, 0.86, 1.0].map((t) => ['后空翻', demoOf('空翻'), t] as const),
  ['单膝硬扛', demoOf('单膝'), 1], ['左手刀贴地划', demoOf('单膝'), 1.62],
  ['跳到最高', demoOf('跳起'), 0.85], ['落地', demoOf('跳起'), 1.22], ['转圈', demoOf('转一整圈'), 0.92], ['迎面大风', demoOf('迎面大风'), 1.8],
];
/** 结算舞：整支每 6 帧一张从正面看；收腿、左右转、转一整圈、收尾各一串连帧，正面、侧面、低机位都看 */
const secsOf = (from: number, to: number, every: number) => Array.from({ length: Math.floor(((to - from) * 60) / every + 1e-6) + 1 }, (_, i) => from + (i * every) / 60);
const danceSides = [['正面', 0, 1.15, 5], ['侧面', 90, 1.15, 5], ['低机位', 20, 0.12, 4.2]] as const;
const pages = <T,>(all: readonly T[], n: number) => Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, i * n + n));

export const views: readonly View[] = [
  { kind: 'faces', title: '表情 · 正面', yaw: 180, faces: allFaces },
  { kind: 'faces', title: '表情 · 斜前', yaw: 140, faces: allFaces },
  { kind: 'faces', title: '表情 · 侧面', yaw: 100, faces: allFaces },
  { kind: 'faces', title: '表情 · 战场光下凑近', yaw: 172, faces: named(['fierce', 'cold', 'shout', 'tired']), close: true },
  { kind: 'faces', title: '眼神、眨眼、喘气 · 正面', yaw: 180, faces: looks },
  ...pages(namedPoses, 12).flatMap((poses, i): View[] => [
    { kind: 'poses', title: `姿势 ${i + 1} · 斜前`, yaw: 145, poses },
    { kind: 'poses', title: `姿势 ${i + 1} · 侧面`, yaw: 90, poses },
  ]),
  { kind: 'poses', title: '侧翻、自转 · 斜前', yaw: 145, poses: turned },
  { kind: 'duo', title: '从裂缝里探出来架住脖子', poses: (['riftReach', 'riftLock', 'riftCut'] as const).map((n) => [n, foxPoses[n], 'both']) },
  ...pages(moments, 2).map((rows, i): View => ({ kind: 'angles', title: `四个机位 ${i + 1}`, rows })),
  ...demos.flatMap((demo): View[] => [{ kind: 'motion', title: `连帧 · ${demo.name}`, demo, side: 78 }, { kind: 'motion', title: `连帧 · ${demo.name} · 斜前`, demo, side: 28 }]),
  ...pages(secsOf(0, 14.05, 6), 48).map((secs, i): View => ({ kind: 'dance', title: `结算舞 ${i + 1} · 正面`, secs, side: 0, up: 1.15, far: 5 })),
  ...([['收腿', 3.1, 4.2, 3], ['左右转', 7.1, 8.95, 5], ['转一整圈', 11.25, 12.4, 3], ['收尾', 12.1, 14, 5]] as const).flatMap(([part, from, to, every]) => danceSides.map(([name, side, up, far]): View => ({ kind: 'dance', title: `结算舞 ${part} · ${name}`, secs: secsOf(from, to, every), side, up, far }))),
];
