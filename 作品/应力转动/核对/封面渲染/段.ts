// 核对-封面渲染：照 AI 封面的构图（「借过一下」梗：李樱从左往右走过监守者、刀刚从右往左扫完，监守者在他身后挨次元斩）用项目自己的管线渲封面，
// 给用户比渲染出来的效果。一秒一个候选构图（视图.ts）。没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { views } from './视图.ts';

export default checkSeg({ sec: views.length });
