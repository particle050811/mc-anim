// 7-世界斩：分镜 7-01 起，整个维度劈成两半，断面盖着星空，很久以后褪掉。画面都在 场/1-教堂前/场景.tsx，这里只给秒。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ChurchFight } from '../../场/1-教堂前/场景.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Picture = () => <ChurchFight t={useSeg(seg).sceneSec} />;
export default definePicture(seg, soundUrl, Picture);
