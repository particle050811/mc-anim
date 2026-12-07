// 第四幕：永冬封山（48.00 – 65.40s）。纯模块。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-永冬封岳/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: 'act4Start',
  end: 'filmEnd',
  continuous: true,
  soundTable,
  sound: () => [],
});
