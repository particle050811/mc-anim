// 裂缝核对段：没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { sequence } from './视图.ts';

export default checkSeg({ sec: sequence.totalSec });
