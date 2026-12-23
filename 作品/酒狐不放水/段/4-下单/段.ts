// 段的窗口、声音 cue（放 音效和配乐、说 台词，每条只写一次；时长、峰值由 anim cues 生成进 声音表）。纯模块。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-教堂前/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: 'order',
  end: 'factory',
  soundTable,
  sound: () => [],
});
