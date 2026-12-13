import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { domainView } from '../../场/1-天陨/地形.ts';
export default defineTerrainView({width:1280,height:720,at:sec=>[domainView('earth',sec-3.15)]});
