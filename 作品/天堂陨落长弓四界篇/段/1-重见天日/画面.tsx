import { Arrival } from '../../场/1-天陨/旅客头衔.tsx';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { Purge } from '../../场/1-天陨/清场.tsx';
import { daybreakStart } from '../../场/1-天陨/耀变.ts';
import { FallingIsles } from './群岛再入.tsx';

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <>
    <Purge realm="earth" sec={daybreakStart + sec}>
      <FallingIsles elapsed={sec}/>
    </Purge>
    <Arrival field="coda" elapsed={sec}/>
  </>;
});
