// 烟、风、灰自己不发光，又不吃场景灯（画的是画面数值），天压暗了要跟着暗，不然像贴上去的。这里给出这一刻该画多亮：开打时是 1，她张开结界以后约 0.65，抽空那一小节约 0.1。
// 场景里的 FieldSky 每一帧把 光色.ts 的明暗写进 hellMood，这里照它算，数和 天光.tsx 的灯同一套；没有这片天的地方是 1。在组件渲染时调，FieldSky 排在前面。
import { clamp01, lerp } from '@engine/core/数学.ts';
import { hellUniforms } from '../地点/教堂外/地狱天.ts';

export const sceneLight = (): number => {
  const { x: dim, y: ember } = hellUniforms.hellMood.value;
  return (1 - 0.92 * dim) * lerp(1, 0.8, clamp01((ember - 0.3) / 0.7));
};
