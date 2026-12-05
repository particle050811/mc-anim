// 6-风矢借道：画面全在 篇/古城寻卷/借刀/画面.tsx（戏在 借刀/戏/03-风矢借道.ts）
import { storySegPicture } from '../../篇/古城寻卷/借刀/画面.tsx';
import { windClock } from '../../篇/古城寻卷/借刀/戏/03-风矢借道.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

// 放箭慢放：画面钟见 03-风矢借道.ts 的 windClock
export default storySegPicture('6-风矢借道', seg, soundUrl, [], windClock.storyOf);
