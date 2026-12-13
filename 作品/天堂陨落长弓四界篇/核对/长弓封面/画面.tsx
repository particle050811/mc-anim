// 0–2 金色、3–5 冰银、6–8 无字。9–12 为第二机位的原纹、星髓、断星和星银，13–16 只显示中央 4∶3。
// 断星定稿用第 1 帧，尺寸与选中的第 11 帧一致，留出方梢与题字之间的空隙。星银对照保留原构图。
import { AbsoluteFill } from 'remotion';
import { definePicture,useSeg } from '@engine/段/段画面.tsx';
import { segFps } from '@engine/段/段定义.ts';
import { Stage } from '../../场/1-天陨/星幕.tsx';
import { BowLimbs } from '../../场/1-天陨/长弓.tsx';
import { samples } from '../../场/1-天陨/星弓/试样.ts';
import { StarHunter } from './人物.tsx';
import { Firmament } from './日蚀.tsx';
import { BowTitle } from './题字.tsx';
import seg from './段.ts';
import sound from './声音地址.生成.ts';

const showcase=[samples['原纹'],samples['星髓'],samples['断星'],samples['星银']];
export default definePicture(seg,sound,()=>{
  const frame=Math.round(useSeg(seg).sec*segFps);
  const review=frame>=9&&frame<=16;
  const variant=review?1:frame%3;
  const limbs=showcase[(frame-9)%showcase.length];
  const fit=review&&limbs===samples['星银'] ? undefined : .931;
  const plate=<AbsoluteFill>
    <Stage strength={.316} exposure={1.015}>
      <Firmament variant={variant}/>
      <StarHunter variant={variant} itemScale={fit}/>
    </Stage>
    {(frame<6||review)&&<BowTitle variant={review||frame<3?0:1}/>}
  </AbsoluteFill>;
  if(!review)return plate;
  return <BowLimbs.Provider value={limbs}>
    {frame<13?plate:<AbsoluteFill style={{background:'#000'}}>
      <AbsoluteFill style={{clipPath:'inset(0 12.5%)'}}>{plate}</AbsoluteFill>
    </AbsoluteFill>}
  </BowLimbs.Provider>;
});
