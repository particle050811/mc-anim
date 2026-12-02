// 7-碎盾：窗口和声音（戏在 篇/古城寻卷/借刀/戏/10-碎盾.ts）。纯模块。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/7-监守者之怒/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: '7-碎盾.起',
  end: '7-碎盾.止',
  soundTable,
  sound: () => [],
});
