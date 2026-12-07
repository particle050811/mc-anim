// 第三幕：暴雪破墙（31.50 – 48.00s，接入真实 Minecraft 雪山地形包 雪原血肉-1207）。纯模块。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-永冬封岳/时间线.ts';
import { snowFleshPack } from '../../场景/雪原血肉坐标.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: 'act3Start',
  end: 'act4Start',
  terrain: [snowFleshPack],
  continuous: true,
  soundTable,
  sound: () => [],
});
