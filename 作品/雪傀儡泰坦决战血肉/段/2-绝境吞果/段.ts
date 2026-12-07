// 第二幕：绝境吞果（16.00 – 31.50s）。纯模块。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-永冬封岳/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: 'act2Start',
  end: 'act3Start',
  continuous: true,
  soundTable,
  sound: () => [],
});
