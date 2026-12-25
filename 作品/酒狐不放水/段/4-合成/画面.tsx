// 4-合成：终端下单，一镜到底的 2D 合成流程，440 颗无尽催化剂并成 40 个锭。画面在 场/1-教堂前/合成/，这里只给秒。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { Synthesis } from '../../场/1-教堂前/合成/画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Picture = () => <Synthesis t={useSeg(seg).sceneSec} />;
export default definePicture(seg, soundUrl, Picture);
