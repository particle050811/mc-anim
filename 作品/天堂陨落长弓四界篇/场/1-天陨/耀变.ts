// 林地场秒。末次起音让云缝里的返照最亮，直射日光留在白天，月壳继续冷却。
import { smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { moonDir, stageYaw } from './起弓点.ts';
const [x,y,z]=moonDir;
export const novaBearing:V3=[
  Math.cos(stageYaw)*x+Math.sin(stageYaw)*z,y,-Math.sin(stageYaw)*x+Math.cos(stageYaw)*z,
];

export const daybreakStart=4.6;
export const lightPeak=daybreakStart+(2932-2706)/60;
export const returnLight=(time:number)=>{
  const t=time-lightPeak;
  const opening=.19*smoothstep(-1.66,-.58,t)+.81*smoothstep(-.82,0,t);
  return opening*(1-smoothstep(0,.704,t));
};
export const afterDay=(sec:number)=>.047*smoothstep(4.65,6.57,sec)+.953*smoothstep(7.54,9.048,sec);
