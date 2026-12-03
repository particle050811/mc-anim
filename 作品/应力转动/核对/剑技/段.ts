// 核对-剑技：李樱拔刀剑剑技（库/特效/拔刀剑剑技/）一招一个镜头，接在时间上（视图.ts）。没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { timeline } from './视图.ts';

export default checkSeg({ sec: timeline.totalSec });
