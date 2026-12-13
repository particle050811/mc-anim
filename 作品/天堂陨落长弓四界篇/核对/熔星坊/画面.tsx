import { definePicture,useSeg } from '@engine/段/段画面.tsx';
import { Foundry } from '../../段/1-无尽锻造/锻造.tsx';
import seg from './段.ts';
import sound from './声音地址.生成.ts';
export default definePicture(seg,sound,()=>{
  const {sec}=useSeg(seg);
  return <Foundry sec={.27} view={Math.min(4,Math.round(sec*60))}/>;
});
