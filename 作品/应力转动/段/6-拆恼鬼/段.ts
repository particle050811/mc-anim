// 6-拆恼鬼：窗口和声音（戏在 篇/古城寻卷/借刀/戏/05-拆恼鬼.ts）。纯模块。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/6-古城借刀/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: '6-拆恼鬼.起',
  end: '6-拆恼鬼.止',
  soundTable,
  sound: () => [],
});
