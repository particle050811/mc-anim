// 李樱对照：按设定图 设定图/李樱/三视图 的视角渲染李樱，给模型和设定图并排、量比例用（旧项目 Composition「李樱对照」，一秒一个视图，视图.ts）。
// 旧项目配的拼图、量比例脚本（工具/李樱对照.py）没搬，要用时从退役包解出来（.agents/memory/旧路线/迁移.md）。
import { checkSeg } from '@engine/段/核对段.ts';
import { views, pageWidth, pageHeight } from './视图.ts';

export default checkSeg({ sec: views.length, aspect: { width: pageWidth, height: pageHeight } });
