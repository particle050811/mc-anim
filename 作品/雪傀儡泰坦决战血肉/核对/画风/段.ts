// 核对-画风：三渲二画布的着色、描边、影子、雾和风雪，三个视图各一小节。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import { barSec, beatAt } from '../../演出/节拍.ts';
import soundTable from './声音表.生成.ts';

const timeline = defineSceneTimeline({ scene: '核对', events: { start: { 在: { sec: 0 } }, end: { 在: { sec: beatAt(3) + barSec } } } });

export default windowSeg(timeline, { start: 'start', end: 'end', terrain: ['雪原血肉-1207'], soundTable });
