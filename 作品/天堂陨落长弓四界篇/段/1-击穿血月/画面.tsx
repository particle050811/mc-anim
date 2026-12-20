import { BloodMoonBar } from '../../场/1-天陨/血月血条.tsx';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { EclipseSequence } from '../../场/1-天陨/血月.tsx';

export default definePicture(seg, soundUrl, () => {
  const { sec, sceneSec } = useSeg(seg);
  return <><EclipseSequence sec={sec}/><BloodMoonBar sceneSec={sceneSec}/></>;
});
