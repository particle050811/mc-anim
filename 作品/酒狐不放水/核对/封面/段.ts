// 核对段：封面候选，一秒一个视图（视图.ts），正片的某一刻换个机位重拍。没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { views } from './视图.ts';

export default checkSeg({ sec: views.length });
