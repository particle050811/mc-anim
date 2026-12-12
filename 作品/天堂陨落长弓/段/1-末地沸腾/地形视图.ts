import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { domainView, islandLead } from '../../场/1-天陨/地形.ts';
import timeline from '../../场/1-天陨/时间线.ts';

export const toIsland = (sec:number) => sec + timeline.events.rings.sec - timeline.events.endIsland.sec;
export default defineTerrainView({
  width:1280, height:720,
  at(sec){
    const local = toIsland(sec);
    return local < -islandLead ? [] : [domainView('end',local)];
  },
});
