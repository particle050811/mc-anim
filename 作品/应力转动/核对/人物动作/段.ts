// 核对-人物动作：视图长短不一，一个接一个排（视图.ts 的 timeline），没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { timeline } from './视图.ts';

export default checkSeg({ sec: Math.ceil(timeline.totalSec * 60) / 60 });
