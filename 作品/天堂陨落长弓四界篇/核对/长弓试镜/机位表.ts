// 各窗口 0–338、339–608 分别对应「星之魔女」和「日照余音」的完整镜头。
// 609–718 旋转展示，719 对照同系列物品图标。封面在「核对-长弓封面」第 9 帧起独立查看。
import { mod } from '@engine/core/数学.ts';
import { segFps } from '@engine/段/段定义.ts';

export const editions=['原纹','星髓','断星','星银'] as const;
export const durationSec=12;
const span=durationSec*segFps;
const marks=[
  {view:'lineup',from:span-1},
  {view:'studio',from:609},
  {view:'closing',from:339},
  {view:'cast',from:0},
] as const;

export function previewAt(sec:number){
  const frame=Math.round(sec*segFps);
  const local=mod(frame,span);
  const mark=marks.find(item=>local>=item.from)!;
  return {
    edition:editions[Math.floor(frame/span)],
    view:mark.view,
    sec:(local-mark.from)/segFps,
    startSec:(frame-local+mark.from)/segFps,
  };
}
