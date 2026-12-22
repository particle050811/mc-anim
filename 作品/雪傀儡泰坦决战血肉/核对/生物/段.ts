// 核对-生物：血肉生物、环境小景、神果，每个视图一小节，机位用各镜头自己的。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import soundTable from './声音表.生成.ts';
import { totalSec } from './镜头表.ts';

const timeline = defineSceneTimeline({ scene: '核对', events: { start: { 在: { sec: 0 } }, end: { 在: { sec: totalSec } } } });

export default windowSeg(timeline, { start: 'start', end: 'end', terrain: [], soundTable });
