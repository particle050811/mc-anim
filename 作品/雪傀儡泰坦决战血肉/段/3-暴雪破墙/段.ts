// 第三幕：暴雪破墙（31.50 – 48.00s）。纯模块。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-永冬封岳/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: 'act3Start',
  end: 'act4Start',
  continuous: true,
  soundTable,
  sound: () => [],
});
