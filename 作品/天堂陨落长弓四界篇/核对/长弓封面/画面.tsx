// 预览前三张分别偏向眼神、弓势和俯视，接下来的三张使用冰银题字。只为封面注册，不进时轴。
import { AbsoluteFill } from 'remotion';
import { definePicture,useSeg } from '@engine/段/段画面.tsx';
import { Stage } from '../../场/1-天陨/星幕.tsx';
import { StarHunter } from './人物.tsx';
import { Firmament } from './日蚀.tsx';
import { BowTitle } from './题字.tsx';
import seg from './段.ts';
import sound from './声音地址.生成.ts';

export default definePicture(seg,sound,()=>{
  const {sec}=useSeg(seg);
  const frame=Math.round(sec*60);
  const variant=frame%3;
  return <AbsoluteFill>
    <Stage strength={.316} exposure={1.015}>
      <Firmament variant={variant}/>
      <StarHunter variant={variant}/>
    </Stage>
    {frame<6&&<BowTitle variant={frame<3?0:1}/>}
  </AbsoluteFill>;
});
