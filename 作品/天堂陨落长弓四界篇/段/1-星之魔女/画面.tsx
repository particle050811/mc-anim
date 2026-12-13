import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { castingTime } from '../../场/1-天陨/时间线.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { Cast } from './施法.tsx';

export default definePicture(seg, soundUrl, () => {
  const { sceneSec } = useSeg(seg);
  return <Cast time={castingTime(sceneSec)}/>;
});
