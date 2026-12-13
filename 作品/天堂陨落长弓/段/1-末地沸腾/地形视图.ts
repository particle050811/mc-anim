import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { domainView, endTerrainVisible } from '../../场/1-天陨/地形.ts';
import timeline from '../../场/1-天陨/时间线.ts';

const leadIn = timeline.events.endIsland.sec - timeline.events.rings.sec;
export const toIsland = (sec: number) => sec - leadIn;

export default defineTerrainView({
  width: 1280, height: 720,
  at(sec) {
    const local = toIsland(sec);
    return endTerrainVisible(local) ? [domainView('end', local)] : [];
  },
});
