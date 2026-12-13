import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { CrossingDragon } from '../../场/1-天陨/邪狱龙过箭.tsx';
import { Purge } from '../../场/1-天陨/清场.tsx';

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <Purge realm="end" sec={sec}><CrossingDragon sec={sec}/></Purge>;
});
