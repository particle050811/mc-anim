// 开头第二镜核对的画面：就是正片那张画面，只把教堂里那一镜换成这一版。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ChurchFight } from '../../场/1-教堂前/场景.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { takeAt } from './视图.ts';

const Picture = () => { const { take, t } = takeAt(useSeg(seg).sec); return <ChurchFight t={t} hallAs={take.cut} />; };
export default definePicture(seg, soundUrl, Picture);
