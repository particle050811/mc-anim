// 起步：核对真实游戏雪山地形包 雪原血肉-1207、Biomancy 2 血肉上山体素与永冬封山雪壳能否在三渲二画布下正常渲染。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import { snowFleshPack } from '../../场景/雪原血肉坐标.ts';
import soundTable from './声音表.生成.ts';

const timeline = defineSceneTimeline({ scene: '核对', events: { start: { 在: { sec: 0 } }, end: { 在: { sec: 2 } } } });

export default windowSeg(timeline, { start: 'start', end: 'end', terrain: [snowFleshPack], soundTable });
