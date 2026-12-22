// 核对-冰雪：冰雪魔法和暴风雪，一个视图对应分镜里一个用得上的样子，照成片的构图和布光摆，长短照分镜的拍数。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import soundTable from './声音表.生成.ts';
import { checkEnd } from './镜头表.ts';

const timeline = defineSceneTimeline({ scene: '核对', events: { start: { 在: { sec: 0 } }, end: { 在: { sec: checkEnd } } } });

export default windowSeg(timeline, { start: 'start', end: 'end', soundTable });
