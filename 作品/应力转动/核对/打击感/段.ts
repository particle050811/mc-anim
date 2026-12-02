// 打击感核对：库/特效/ 的冲击扭曲、震屏、打击停顿、命中火花、残影、监守者音爆过程、爆炸，摆在古城4x 的场子里看（视图.ts，几个例子接着排）。没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { timeline } from './视图.ts';

export default checkSeg({ sec: timeline.totalSec });
