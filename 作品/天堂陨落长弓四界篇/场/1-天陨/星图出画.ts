// 从星图光点过渡到地面镜头的同一束。目光先到林地，星矢从画幅上沿离开，再在仰拍时入画。
// 低空沿用原实景的摄影时标。接点处时钟与变化率均为 1，最后十帧不改动地面时刻。
import {islandArrowHeight} from './地形.ts';
const join=1.22, source=.995, rate=.117;
const ramp=join-source-join*rate;
const degree=join*(1-rate)/ramp;
export const alignGround=(s:number)=>s>=join?s:source+rate*s+ramp*(Math.max(0,s)/join)**degree;
export const startHeight=islandArrowHeight(source);
const speed=(islandArrowHeight(source-.00001)-islandArrowHeight(source+.00001))*50000*rate;
export const incoming={x:.22*Math.cos(.84),z:.22*Math.sin(.84),rise:speed*(2.4+.12)/(.945*1.38*3)};
