// 7-传送脱身：窗口和声音（戏在 篇/古城寻卷/借刀/戏/13-报丧.ts）。纯模块。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/7-监守者之怒/时间线.ts';
import { lineEvent, segLines } from '../../篇/古城寻卷/借刀/场表.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: '7-传送脱身.起',
  end: '7-传送脱身.止',
  soundTable,
  // 台词在戏里写开口（场表.ts 换成 说:<id> 事件）；音效全在场时间线上
  sound: ({ 说: say, events }) => segLines('7-传送脱身').map((id) => say(id, events[lineEvent(id)])),
});
