// 间奏（S13～S16）：残雪上的两颗果子，吃下去，黑暗里亮起一双大眼。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ShotReel, type ShotPicture } from '../../演出/放映.tsx';
import s13 from '../../镜头/S13-裂缝/画面.tsx';
import s14 from '../../镜头/S14-双果/画面.tsx';
import s15 from '../../镜头/S15-吃下/画面.tsx';
import s16 from '../../镜头/S16-亮眼/画面.tsx';
import { shots } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const pictures: Record<string, ShotPicture> = {
  'S13-裂缝': s13,
  'S14-双果': s14,
  'S15-吃下': s15,
  'S16-亮眼': s16,
};

export default definePicture(seg, soundUrl, () => {
  const { sceneSec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sceneSec} shots={shots} pictures={pictures} />;
});
