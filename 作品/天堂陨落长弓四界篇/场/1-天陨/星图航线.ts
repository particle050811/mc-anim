// 星图向实景交接时沿实际落点机位预选区段。航线在林地段开始时结束，近景继续走原有定级。
// 预览档沿用原版较粗的像素门槛时，额外限制星图的换级门槛，避免交给林地的第一帧换级。
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import type { Route } from '@engine/voxel/选区段.ts';
import { domainView } from './地形.ts';
import { pillarDuration } from './星图机位.ts';

const width = 1280, height = 720;
export const chartStart = -pillarDuration;
export const codaStart = 4.6;

export function surveyRoute(sec: number, aspect: number, pixel: number): Route | undefined {
  const coda = sec >= codaStart;
  if (!coda && sec >= 0) return undefined;
  return {
    sec,
    range: coda ? [codaStart, 9.1] : [chartStart, 0],
    // 片尾只需稳住回望时短暂出现在视轴上的地表，短前瞻即可跨过抬镜点。
    lod: coda
      ? { lookSec: .35, hold: true, thresholdScale: 1.2, floorScale: .5 }
      : { lookSec: 2, hold: true, thresholdScale: Math.min(1.55, 3.45 / pixel), floorScale: .08 },
    at: (t, camera) => domainView('earth', t).place(camera, aspect),
  };
}

export function surveyPlan(start: number) {
  return defineTerrainView({
    width, height,
    at(sec, clock) {
      const local = start + sec;
      const view = domainView('earth', local);
      const route = surveyRoute(local, width / height, view.pixel);
      if (!route) return [view];
      return [{ ...view, look: {
        route, frameSec: 1 / clock.fps, secLeft: clock.secLeft, secSinceStart: clock.secSinceStart,
      } }];
    },
  });
}
