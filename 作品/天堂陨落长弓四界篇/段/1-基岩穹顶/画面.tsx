import { roofLead } from '../../场/1-天陨/穹顶轨道.ts';
import { Arrival } from '../../场/1-天陨/旅客头衔.tsx';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { RoofPass } from '../../场/1-天陨/穹顶.tsx';
export default definePicture(seg,soundUrl,()=>{
  const {sec}=useSeg(seg);
  return <><RoofPass sec={sec-roofLead}/><Arrival field="nether" elapsed={sec}/></>;
});
