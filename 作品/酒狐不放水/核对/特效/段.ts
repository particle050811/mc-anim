// 核对段：一秒一个视图（视图.ts）。没有声音；要声音的照 核对/段框架示范 写成窗口段。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { views } from './视图.ts';

export default checkSeg({ sec: views.length });
