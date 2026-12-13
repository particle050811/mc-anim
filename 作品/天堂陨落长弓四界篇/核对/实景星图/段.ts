import {windowSeg} from '@engine/段/窗口段.ts';
import timeline from '../../场/1-天陨/时间线.ts';
import {terrainIds,flightPack} from '../../场/1-天陨/地形包.ts';
export default windowSeg({...timeline,scene:'核对'}, {start:'forge',end:{长秒:4.7},terrain: [...terrainIds('earth'),flightPack],excludeSceneSound:true});
