// 地形调试里改挑区段的那几项（调试.tsx 文件头）：加载视点、分级色调 的 定级、真几何，和切级日志要的参数。纯模块：
// 体素世界每帧挑区段、加载计划在 Node 里逐帧挑区段（加载计划.ts）走同一个包装，开着这几项时计划和画面才对得上。
import * as THREE from 'three';
import { trialParams } from '../core/试看.ts';
import { forceLevel, gradeTrial, type LevelBox } from './分级色调.ts';
import { pickSections, type PickSectionsParams, type SectionId } from './区段.ts';
import type { VoxelSource } from './生成.ts';
import { makeFrustumTest } from './视锥.ts';

export type Pos = number[];
type Region = { 名: string; '点': Pos[]; 色?: string; '场景'?: boolean };
type LoadView = { 位: Pos; 远?: number; '场景'?: boolean };
type DebugSource = Pick<VoxelSource, '采样' | 'toScene'>;

export const regionsParam = () => trialParams<Region[]>('区域');
export const loadViewParam = () => trialParams<LoadView>('加载视点');
export const pickLogOn = () => trialParams<boolean>('切级日志') === true;

// 游戏坐标 → 场景坐标：[x, y, z] 三个都给；[x, z] 两个给的是水平位置（y 由调用方补）
export const toScene = (source: DebugSource, p: Pos, isScene?: boolean): number[] | null => {
  if (isScene) return p.length === 3 ? p : [p[0]!, p[1]!, NaN];
  if (!source.toScene) {
    console.warn('[地形调试] 这个体素来源没给 toScene，游戏坐标换不成场景坐标；改写 场景: true 用场景坐标');
    return null;
  }
  if (p.length === 3) return source.toScene(p);
  const s = source.toScene([p[0]!, 0, p[1]!]);
  return [s[0]!, s[1]!, NaN];
};
const probe = { z: 0, crown: 0 };
export const groundZ = (source: DebugSource, x: number, y: number) => {
  source.采样(x, y, probe);
  return probe.z + probe.crown;
};

// 定级的框换成场景坐标的水平范围（没开返回 null）：定级框 每个框两个对角，没给就拿各个 区域 的外接框
const forcedLevelScene = (source: DebugSource): { level: number; boxes: LevelBox[] } | null => {
  const grade = gradeTrial();
  const level = grade['定级'];
  if (level === undefined) return null;
  const groups = grade['定级框']?.map((corners) => ({ corners: corners as Pos[], isScene: grade['场景'] })) ?? regionsParam()?.map((r) => ({ corners: r['点'], isScene: r['场景'] })) ?? [];
  const boxes = groups.flatMap(({ corners, isScene }): LevelBox[] => {
    const pts = corners.map((p) => toScene(source, p, isScene)).filter((p): p is number[] => !!p);
    if (!pts.length) return [];
    const xs = pts.map((p) => p[0]!), ys = pts.map((p) => p[1]!);
    return [[Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]];
  });
  if (!boxes.length) {
    console.warn('[分级色调] 定级 要配 定级框 或 区域，这次不定级');
    return null;
  }
  return { level, boxes };
};
// 加载视点换成场景坐标（没开返回 null）
const loadViewScene = (source: DebugSource): number[] | null => {
  const v = loadViewParam();
  if (!v) return null;
  const p = toScene(source, v.位, v['场景']);
  if (!p) return null;
  if (Number.isNaN(p[2])) p[2] = groundZ(source, p[0]!, p[1]!) + 2;
  return p;
};

// 真几何：望远（engine/段/望远.ts）把裁剪矩阵、倍数挂在 globalThis 上；没开、这一页不是望远时返回 undefined。Node 里算望远的计划时由计划预设挂上
type TeleView = { crop: THREE.Matrix4; zoom: number };
export const teleView = () => (gradeTrial()['真几何'] ? (globalThis as { __animTele?: TeleView }).__animTele : undefined);
/** 真几何开着：望远后的视野判断（替掉照原整帧镜头建的那个）；视锥.ts 的判断函数共用一个视锥，拿了它就别再照镜头另建 */
export const teleInView = (camera: THREE.Camera) => {
  const tele = teleView();
  return tele ? makeFrustumTest({ projectionMatrix: tele.crop.clone().multiply(camera.projectionMatrix), matrixWorldInverse: camera.matrixWorldInverse } as THREE.Camera) : undefined;
};

/**
 * 这一帧挑区段都走返回的函数；这几项都没开时返回的就是 区段.ts 的 pickSections 本身。
 * picked：切级日志要挑出这份名单的那次参数（页面上给，Node 里不给）
 */
export const debugPick = (source: DebugSource, picked?: (list: SectionId[], params: PickSectionsParams) => void): typeof pickSections => {
  const loadView = loadViewScene(source);
  const forced = forcedLevelScene(source);
  const logOn = !!picked && pickLogOn();
  if (!loadView && !forced && !logOn && !gradeTrial()['真几何']) return pickSections;
  const far = loadViewParam()?.远;
  return (params) => {
    const tele = teleView();
    let used: PickSectionsParams = tele ? { ...params, pixelAngle: params.pixelAngle / tele.zoom } : params;
    if (loadView) used = { ...used, camPos: loadView, farM: far ?? params.farM, inView: () => true };
    const raw = pickSections(used);
    const list = forced ? forceLevel(raw, forced.level, forced.boxes) : raw;
    if (logOn) picked!(list, used);
    return list;
  };
};
