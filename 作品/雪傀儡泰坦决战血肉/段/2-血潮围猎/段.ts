// 对峙（S05～S12）：主角居中背影，敌人一拨比一拨大，最后被血浪吞掉。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-风雪葬肉山/时间线.ts';
import { packsOf } from '../../手书/镜头.ts';
import soundTable from './声音表.生成.ts';
import { shots } from './镜头表.ts';

export default windowSeg(timeline, { start: 'fleshHerd', end: 'crevice', terrain: packsOf(shots), soundTable, sound: () => [] });
