// 末地全环到外岛共用落点时钟，航线定级跨过分段边界。页面和加载计划都走同一条航线。
// 取《应力转动》五秒前瞻和留细。俯冲速度高，720p 预览也要在岛岸投影退去前选好落点的 L0。
import { defineTerrainView, type TerrainCanvasView } from '@engine/voxel/地形视图.ts';
import type { Route } from '@engine/voxel/选区段.ts';
import { domainView, endTerrainVisible, locations } from './地形.ts';
import timeline from './时间线.ts';

const { rings, endIsland, turn } = timeline.events;
const range = [rings.sec - endIsland.sec, turn.sec - endIsland.sec] as const;
const lod = { lookSec: 5, hold: true, thresholdScale: 1.85, floorScale: .125 } as const;
const width = 1280, height = 720;

// 引擎按视距缓存航线表。只把选区半径向上取整，每一倍分四档，近地仍用原视距。
// 相机、雾和远裁剪面都保留原来的连续值，跨档只影响远雾以外要备的区段。
function selectionRadius(farM: number) {
  if (farM <= locations.end.farM || farM >= 3700) return farM;
  const step = Math.max(64, 2 ** (Math.floor(Math.log2(farM)) - 2));
  return Math.min(3700, Math.ceil(farM / step) * step);
}

export function endFlight(sec: number, aspect: number, view: TerrainCanvasView = domainView('end', sec)) {
  const route: Route = {
    sec, range, lod,
    at(t, camera) {
      if (!endTerrainVisible(t)) return null;
      return domainView('end', t).place(camera, aspect);
    },
  };
  return { route, view: { ...view, farM: selectionRadius(view.farM) } };
}

export function endFlightPlan(toIsland: (sec: number) => number) {
  return defineTerrainView({
    width, height,
    at(sec, clock) {
      const local = toIsland(sec);
      if (!endTerrainVisible(local)) return [];
      const { route, view } = endFlight(local, width / height);
      return [{ ...view, look: {
        route, frameSec: 1 / clock.fps, secLeft: clock.secLeft, secSinceStart: clock.secSinceStart,
      } }];
    },
  });
}
