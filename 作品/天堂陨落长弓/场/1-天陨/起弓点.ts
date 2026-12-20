import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';

export const clearing: V3 = [7952.5,110,-5505.5];
export const stageYaw = rad(135);
export const skyAngle = rad(37), bearing = rad(-11);
export const moonDir: V3 = [Math.sin(bearing)*Math.cos(skyAngle), Math.sin(skyAngle), -Math.cos(bearing)*Math.cos(skyAngle)];
export const cloudBase=88, cloudDepth=93;
