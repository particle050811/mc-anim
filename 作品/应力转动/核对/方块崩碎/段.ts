// 核对-方块崩碎：古城4x 里三个崩碎例子（例子.ts）和洞壁近景，镜头接在时间上（视图.ts）。没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { timeline } from './视图.ts';

export default checkSeg({ sec: timeline.totalSec });
