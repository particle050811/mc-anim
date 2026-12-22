// 决战（S17～S22）：两拍一切，每一格双方都在出手。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-风雪葬肉山/时间线.ts';
import { packsOf } from '../../手书/镜头.ts';
import soundTable from './声音表.生成.ts';
import { shots } from './镜头表.ts';

export default windowSeg(timeline, { start: 'titanReveal', end: 'oneArmed', terrain: packsOf(shots), soundTable, sound: () => [] });
