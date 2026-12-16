import { Arrival } from '../../场/1-天陨/旅客头衔.tsx';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { smoothstep } from '@engine/core/数学.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { Purge } from '../../场/1-天陨/清场.tsx';
import { scars } from '../../场/1-天陨/地壳.ts';
import { IslandFracture } from './贯穿群岛.tsx';

export default definePicture(seg, soundUrl, () => {
  const { sec, events } = useSeg(seg);
  const time = sec + .1 * smoothstep(3.6, 5.25, sec);
  return <>
    <Purge realm="sky" sec={time}>
      {time > scars('sky')[0].at && <IslandFracture sec={time}/>}
    </Purge>
    <Arrival field="sky" elapsed={sec - events.turn}/>
  </>;
});
