// 6-追兵落城：画面全在 篇/古城寻卷/借刀/画面.tsx（戏在 借刀/戏/02-追兵落城.ts）；这段说的台词在这里引句模块（嘴、点头）
import { storySegPicture } from '../../篇/古城寻卷/借刀/画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import liuDontShoot from '../../台词/6-刘心忠-别乱射.ts';
import hpComeUp from '../../台词/6-黄叛-上来正好.ts';

export default storySegPicture('6-追兵落城', seg, soundUrl, [liuDontShoot, hpComeUp]);
