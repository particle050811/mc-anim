// 核对-监守者动作：库/生物/ 监守者动作库的每个动作在古城4x 场子里演一遍（视图.ts，接着排）。没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { timeline } from './视图.ts';

export default checkSeg({ sec: timeline.totalSec });
