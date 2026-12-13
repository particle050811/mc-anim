import { Purge } from '../../场/1-天陨/清场.tsx';
import { Arrival } from '../../场/1-天陨/旅客头衔.tsx';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
export default definePicture(seg,soundUrl,()=>{
  const {sec}=useSeg(seg);
  return <><Purge realm="sky" sec={sec-1.5}/><Arrival field="sky" elapsed={sec}/></>;
});
