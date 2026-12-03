// 核对-爆炸环境：爆炸、音爆、环境交互、黑暗里的光，一个例子一个镜头接着排（视图.ts）。没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { timeline } from './视图.ts';

export default checkSeg({ sec: timeline.totalSec });
