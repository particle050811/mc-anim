// 酒狐演技核对：表情总表（正面、斜前、侧面），姿势总表（斜前、侧面）。一秒一页（纯数据，段.ts 也读）。
import { foxFaces, type FoxFace, type FoxFaceName } from '../../角色/酒狐表情.ts';
import { foxPoses, type FoxPose, type FoxPoseName } from '../../角色/酒狐姿势.ts';
import type { FoxHold } from '../../角色/酒狐.tsx';
import { demos, type Demo } from './示范.ts';

type PoseCell = readonly [title: string, pose: FoxPose, hold: FoxHold];
/** yaw：她转过去多少度看镜头（180 正对） */
export type View =
  | { kind: 'faces'; title: string; yaw: number; faces: readonly (readonly [name: string, face: FoxFace])[]; /** 凑近看，暗底红光 */ close?: boolean }
  | { kind: 'poses'; title: string; yaw: number; poses: readonly PoseCell[] }
  | { kind: 'motion'; title: string; demo: Demo; /** 从哪边看：她正前方起往她左手边转多少度 */ side: number };

const named = (names: readonly FoxFaceName[]) => names.map((n) => [n, foxFaces[n]] as const);
const allFaces = named(Object.keys(foxFaces) as FoxFaceName[]);
/** 往四边看、眨到一半、喘气时嘴的大小 */
const looks: readonly (readonly [string, FoxFace])[] = [
  ['看她的左边', { ...foxFaces.focus, look: [1, 0] }], ['看她的右边', { ...foxFaces.focus, look: [-1, 0] }], ['往上看', { ...foxFaces.focus, look: [0, 1] }], ['往下看', { ...foxFaces.focus, look: [0, -1] }],
  ...[0.25, 0.5, 0.75, 1].map((k) => [`眨眼 ${k}`, { ...foxFaces.calm, lidR: k, lidL: k, arc: -0.3 * k }] as const),
  ...[0.45, 0.9, 1.3].map((k) => [`喘 ${k}`, { ...foxFaces.tired, gape: k }] as const),
];
const holdOf = (n: FoxPoseName): FoxHold => (/^(dual|cross|spin|pant)/.test(n) ? 'both' : /^(iai|tablet|hopBack|noto)$/.test(n) ? 'none' : 'R');
const namedPoses = (Object.keys(foxPoses) as FoxPoseName[]).map((n): PoseCell => [n, foxPoses[n], holdOf(n)]);
/** 侧翻、自转：刀和身子保持原样一起转 */
const turned = (['spin', 'dualOpen'] as const).flatMap((n) => ([[0, 0], [45, 0], [90, 0], [0, 90], [0, 180], [70, 120]] as const).map(([roll, drill]): PoseCell => [`${n} 侧翻 ${roll} 自转 ${drill}`, { ...foxPoses[n], ground: 0, lift: 0.4, roll, drill }, 'both']));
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
  ...demos.flatMap((demo): View[] => [{ kind: 'motion', title: `连帧 · ${demo.name}`, demo, side: 78 }, { kind: 'motion', title: `连帧 · ${demo.name} · 斜前`, demo, side: 28 }]),
];
