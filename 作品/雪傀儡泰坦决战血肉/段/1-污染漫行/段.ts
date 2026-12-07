// 第一幕：污染漫行（0.00 – 16.00s）。纯模块：声明依赖真实游戏地形包 雪原血肉-1207。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-永冬封岳/时间线.ts';
import { snowFleshPack } from '../../场景/雪原血肉坐标.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: 'act1Start',
  end: 'act2Start',
  terrain: [snowFleshPack],
  soundTable,
  sound: () => [],
});
