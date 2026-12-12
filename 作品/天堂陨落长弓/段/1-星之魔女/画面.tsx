import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { Cast } from './施法.tsx';

export default definePicture(seg, soundUrl, () => {
  const { sec, sceneSec } = useSeg(seg);
  return <Cast sec={sec} time={sceneSec}/> ;
});
