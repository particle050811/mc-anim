// 5-锻刀：合成表上拼出无尽拔刀剑，小狐狸一跃化成刀，落进酒狐手里。画面在 场/1-教堂前/狐火/，这里只给秒。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { FoxOrder } from '../../场/1-教堂前/狐火/画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Picture = () => <FoxOrder t={useSeg(seg).sceneSec} />;
export default definePicture(seg, soundUrl, Picture);
