// 核对-角色：小雪傀儡和雪傀儡泰坦在分镜里用得上的样子，一个视图一小节。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import { reelEnd } from './镜头表.ts';
import soundTable from './声音表.生成.ts';

const timeline = defineSceneTimeline({ scene: '核对', events: { start: { 在: { sec: 0 } }, end: { 在: { sec: reelEnd } } } });

export default windowSeg(timeline, { start: 'start', end: 'end', soundTable });
