// 7-4-3 报告的地形视图（engine/voxel/地形视图.ts）：
// 室外两镜均在 480×400 边城 28m 高城墙内、朝东偏北（ENE）机械运河与东城墙取景（完全避开北门洞），
// 城外导入地形被高墙与建筑 100% 遮挡；室内三镜窗外亦由边城网格呈现，故全段不挂体素世界，不改动 主世界-116 裁包。
import type { TerrainCanvasView } from '@engine/voxel/地形视图.ts';
import { lastSec as lastSec6 } from '../../../篇/古城寻卷/边城追兵/编排.ts';
import * as choreo from './编排.ts';

export const pitSceneT = lastSec6;
export const inPitShot = (sec: number) => sec < choreo.shot2End;
export const reportTerrainView = (_sec: number): TerrainCanvasView[] => [];
