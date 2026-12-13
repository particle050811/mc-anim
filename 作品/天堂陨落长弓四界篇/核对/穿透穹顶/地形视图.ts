import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { domainView } from '../../场/1-天陨/地形.ts';
import { smoothstep } from '@engine/core/数学.ts';
export default defineTerrainView({width:1280,height:720,at:sec=>[domainView('nether',sec-1.25)]});
