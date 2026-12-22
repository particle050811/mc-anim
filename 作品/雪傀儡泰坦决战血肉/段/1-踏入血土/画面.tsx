// 漫行（S01～S04）：一小节一镜，雪原越走越脏。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import s01 from '../../镜头/S01-净雪/画面.tsx';
import s02 from '../../镜头/S02-初染/画面.tsx';
import s03 from '../../镜头/S03-侵蚀/画面.tsx';
import s04 from '../../镜头/S04-深处/画面.tsx';
import { shots } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const pictures: Record<string, ShotPicture> = {
  'S01-净雪': s01,
  'S02-初染': s02,
  'S03-侵蚀': s03,
  'S04-深处': s04,
};

export default definePicture(seg, soundUrl, () => {
  const { sceneSec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sceneSec} shots={shots} pictures={pictures} />;
});
