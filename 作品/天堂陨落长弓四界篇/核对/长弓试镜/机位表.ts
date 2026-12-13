// 每款前 339 帧和后 270 帧分别对应「星之魔女」和「日照余音」的整段，余下 111 帧做无界面展示。
// 以正片 60 帧时基换算，各组在接弓、离弦等边界处的姿势和视锥必须相同。
import { mod } from '@engine/core/数学.ts';
export const editions=['原纹','星髓','断星','星银'] as const;
export const durationSec=12;
const closing=339, studio=closing+270;

export function previewAt(sec:number){
  const frame=Math.round(sec*60);
  const local=mod(frame,60*durationSec);
  const offset=local<closing?0:local<studio?closing:studio;
  return {
    edition:editions[Math.floor(frame/(durationSec*60))],
    view:local<closing?'cast':local<studio?'closing':'studio',
    sec:(local-offset)/60,
    startSec:(frame-local+offset)/60,
  };
}
