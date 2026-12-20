import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { RoofPass } from '../../场/1-天陨/穹顶.tsx';
import { Arrival } from '../../场/1-天陨/旅客头衔.tsx';

export default definePicture(seg, soundUrl, () => {
  const { sec, events } = useSeg(seg);
  return <>
    <RoofPass sec={sec}/>
    <Arrival field="nether" elapsed={sec - events.roof}/>
  </>;
});
