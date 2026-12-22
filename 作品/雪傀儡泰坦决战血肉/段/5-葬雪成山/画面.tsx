// 埋葬（S23～S25）：独臂抱住核心，整片天塌下来，成了雪山。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ShotReel, type ShotPicture } from '../../演出/放映.tsx';
import s23a from '../../镜头/S23a-独臂/画面.tsx';
import s23b from '../../镜头/S23b-抱住/画面.tsx';
import s24a from '../../镜头/S24a-天塌/画面.tsx';
import s24b from '../../镜头/S24b-埋葬/画面.tsx';
import s25a from '../../镜头/S25a-雪山/画面.tsx';
import { shots } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const pictures: Record<string, ShotPicture> = {
  'S23a-独臂': s23a,
  'S23b-抱住': s23b,
  'S24a-天塌': s24a,
  'S24b-埋葬': s24b,
  'S25a-雪山': s25a,
  'S25b-余光': s25a,
};

export default definePicture(seg, soundUrl, () => {
  const { sceneSec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sceneSec} shots={shots} pictures={pictures} />;
});
