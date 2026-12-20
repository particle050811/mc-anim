import { windowSeg } from '@engine/段/窗口段.ts';
import { terrainIds } from '../../场/1-天陨/地形包.ts';
import timeline from '../../场/1-天陨/时间线.ts';
import { editions, durationSec } from './机位表.ts';
export default windowSeg({...timeline,scene:'核对'},{
  start:'forge',end:{长秒:editions.length*durationSec},terrain:terrainIds('earth'),excludeSceneSound:true,
});
