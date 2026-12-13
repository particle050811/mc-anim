// 地面看到的是射击时同一个日心。地表、烟、体积云和天空共用一个光变曲线。
// 配乐的最后一次起音在 48.871 秒，最近一格为 2932，时间以林地画面的局部钟为准。
import { smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { moonDir, stageYaw } from './起弓点.ts';
const [x,y,z]=moonDir;
export const novaBearing:V3=[
  Math.cos(stageYaw)*x+Math.sin(stageYaw)*z,y,-Math.sin(stageYaw)*x+Math.cos(stageYaw)*z,
];
export const lightPeak=4.6+(2932-2706)/60;
export const returnLight=(time:number)=>{
  const t=time-lightPeak;
  return (.18*smoothstep(-1.31,-.36,t)+.82*smoothstep(-.49,0,t))*(1-smoothstep(.0,.704,t));
};
export const afterDay=(sec:number)=> .047*smoothstep(4.65,6.57,sec)+.953*smoothstep(7.84,9.095,sec);
