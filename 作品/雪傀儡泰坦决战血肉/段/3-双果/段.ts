// 间奏（S13～S16）：残雪上的两颗果子，吃下去，黑暗里亮起一双大眼。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-风雪葬肉山/时间线.ts';
import { packsOf } from '../../演出/镜头.ts';
import soundTable from './声音表.生成.ts';
import { shots } from './镜头表.ts';

export default windowSeg(timeline, { start: 'crevice', end: 'titanReveal', terrain: packsOf(shots), soundTable, sound: () => [] });
