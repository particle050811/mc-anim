// 7-报丧：窗口和声音（戏在 篇/古城寻卷/借刀/戏/13-报丧.ts）。纯模块。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/7-监守者之怒/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: '7-报丧.起',
  end: '7-报丧.止',
  soundTable,
  sound: () => [],
});
