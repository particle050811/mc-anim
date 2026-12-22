// 决战（S17～S22）：两拍一切，每一格双方都在出手。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ShotReel, type ShotPicture } from '../../演出/放映.tsx';
import s17 from '../../镜头/S17-泰坦/画面.tsx';
import s18a from '../../镜头/S18a-对峙/画面.tsx';
import s18b from '../../镜头/S18b-环冰/画面.tsx';
import s19a from '../../镜头/S19a-扎满/画面.tsx';
import s19b from '../../镜头/S19b-缠臂/画面.tsx';
import s20a from '../../镜头/S20a-对撞/画面.tsx';
import s20b from '../../镜头/S20b-光束/画面.tsx';
import s21a from '../../镜头/S21a-雪阵/画面.tsx';
import s21b from '../../镜头/S21b-贯穿/画面.tsx';
import s22a from '../../镜头/S22a-过载/画面.tsx';
import s22b from '../../镜头/S22b-炸断/画面.tsx';
import { shots } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const pictures: Record<string, ShotPicture> = {
  'S17-泰坦': s17,
  'S18a-对峙': s18a,
  'S18b-环冰': s18b,
  'S19a-扎满': s19a,
  'S19b-缠臂': s19b,
  'S20a-对撞': s20a,
  'S20b-光束': s20b,
  'S21a-雪阵': s21a,
  'S21b-贯穿': s21b,
  'S22a-过载': s22a,
  'S22b-炸断': s22b,
};

export default definePicture(seg, soundUrl, () => {
  const { sceneSec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sceneSec} shots={shots} pictures={pictures} />;
});
