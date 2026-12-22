// 对峙（S05～S12）：主角居中背影，敌人一拨比一拨大，最后被血浪吞掉。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import s05 from '../../镜头/S05-肉畜/画面.tsx';
import s06 from '../../镜头/S06-肉块/画面.tsx';
import s07 from '../../镜头/S07-同类/画面.tsx';
import s08 from '../../镜头/S08-睁眼/画面.tsx';
import s09 from '../../镜头/S09-血肉巨山/画面.tsx';
import s10 from '../../镜头/S10-仰视/画面.tsx';
import s11 from '../../镜头/S11-一颗雪球/画面.tsx';
import s12 from '../../镜头/S12-血浪/画面.tsx';
import { shots } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const pictures: Record<string, ShotPicture> = {
  'S05-肉畜': s05,
  'S06-肉块': s06,
  'S07-同类': s07,
  'S08-睁眼': s08,
  'S09-血肉巨山': s09,
  'S10-仰视': s10,
  'S11-一颗雪球': s11,
  'S12-血浪': s12,
};

export default definePicture(seg, soundUrl, () => {
  const { sceneSec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sceneSec} shots={shots} pictures={pictures} />;
});
