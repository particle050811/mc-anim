// 埋葬（S23～S25）：独臂抱住核心，整片天塌下来，成了雪山。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-风雪葬肉山/时间线.ts';
import { packsOf } from '../../演出/镜头.ts';
import soundTable from './声音表.生成.ts';
import { shots } from './镜头表.ts';

export default windowSeg(timeline, { start: 'oneArmed', end: 'filmEnd', terrain: packsOf(shots), soundTable, sound: () => [] });
