// 由场内连续预混统一取样，尾声与主片没有第二次起音。
import { terrainIds } from '../../场/1-天陨/地形包.ts';
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-天陨/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: 'afterlight',
  end: 'out',
  terrain: terrainIds('earth'),
  soundTable,
});
