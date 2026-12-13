import { Arrival } from '../../场/1-天陨/旅客头衔.tsx';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { orbitTime } from '../../场/1-天陨/末地时钟.ts';
import { EndOrbit } from './远域.tsx';

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <><EndOrbit sec={orbitTime(sec)} /><Arrival field="end" elapsed={sec}/></>;
});
