// 核对-起步 的地形视图（测试真实雪山与血肉上山）
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import type { Cam } from '@engine/core/机位.ts';
import { onGround } from '../../场景/雪原血肉坐标.ts';
import { snowFleshTerrainView } from '../../场景/雪原血肉视图.ts';
import seg from './段.ts';

export const checkCam: Cam = {
  pos: onGround(776, -582, 16),
  tgt: [856, -567, 94],
  lens: 22,
};

export default defineTerrainView({ width: seg.width, height: seg.height, at: () => [snowFleshTerrainView(checkCam)] });
