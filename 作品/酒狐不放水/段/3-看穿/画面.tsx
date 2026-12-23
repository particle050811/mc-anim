// 3-看穿：分镜 3-01～3-02，烟散她没事，镜头穿过基岩找到黑曜石柱。画面都在 场/1-教堂前/场景.tsx，这里只给秒。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ChurchFight } from '../../场/1-教堂前/场景.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Picture = () => <ChurchFight t={useSeg(seg).sceneSec} />;
export default definePicture(seg, soundUrl, Picture);
