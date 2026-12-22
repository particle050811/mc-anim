// 核对-血肉：反派（原始血肉泰坦）和它的技能，一个视图对应分镜里的一镜。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import { packsOf } from '../../手书/镜头.ts';
import { checkEnd, checkShots } from './镜头表.ts';
import soundTable from './声音表.生成.ts';

const timeline = defineSceneTimeline({ scene: '核对', events: { start: { 在: { sec: 0 } }, end: { 在: { sec: checkEnd } } } });

export default windowSeg(timeline, { start: 'start', end: 'end', terrain: packsOf(checkShots), soundTable });
