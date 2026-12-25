// 5-锻刀：匠魂工具台上拼出无尽拔刀剑，落进酒狐手里。画面在 场/1-教堂前/锻刀/，这里只给秒。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { BladeForge } from '../../场/1-教堂前/锻刀/画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Picture = () => <BladeForge t={useSeg(seg).sceneSec} />;
export default definePicture(seg, soundUrl, Picture);
