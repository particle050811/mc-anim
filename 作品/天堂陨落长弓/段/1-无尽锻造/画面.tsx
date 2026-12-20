import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { Foundry } from './锻造.tsx';

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <Foundry sec={sec} />;
});
