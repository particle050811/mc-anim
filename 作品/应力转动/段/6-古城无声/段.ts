// 6-古城无声：窗口和声音（戏在 篇/古城寻卷/借刀/戏/01-古城无声.ts）。纯模块。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/6-古城借刀/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: '6-古城无声.起',
  end: '6-古城无声.止',
  soundTable,
  sound: () => [],
});
