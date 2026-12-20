import { windowSeg } from '@engine/段/窗口段.ts';
import { flightPack, terrainIds } from '../../场/1-天陨/地形包.ts';
import timeline from '../../场/1-天陨/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: 'radar',
  end: 'earth',
  terrain: [...terrainIds('earth'), flightPack],
  soundTable,
});
