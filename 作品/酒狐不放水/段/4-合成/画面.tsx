// 4-合成：终端里跳出一只小狐狸替她跑单，叼一样料长一条尾巴，九尾卷成无尽催化剂，再砸成 4 个锭。画面在 场/1-教堂前/狐火/，这里只给秒。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { FoxOrder } from '../../场/1-教堂前/狐火/画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Picture = () => <FoxOrder t={useSeg(seg).sceneSec} />;
export default definePicture(seg, soundUrl, Picture);
