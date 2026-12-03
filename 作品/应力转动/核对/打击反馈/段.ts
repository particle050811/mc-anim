// 打击反馈核对：库/特效/ 的打中（打中计划.ts）、受击位移、交锋、护盾裂纹，摆在古城4x 的场子里看（视图.ts，几个例子接着排）。没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { timeline } from './视图.ts';

export default checkSeg({ sec: timeline.totalSec });
