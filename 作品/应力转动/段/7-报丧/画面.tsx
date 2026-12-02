// 7-报丧：画面全在 篇/古城寻卷/借刀/画面.tsx（戏在 借刀/戏/13-报丧.ts）；这段说的台词在这里引句模块（嘴、点头）
import { storySegPicture } from '../../篇/古城寻卷/借刀/画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import liReportMyDeath from '../../台词/7-李樱-报丧.ts';
import hpDead from '../../台词/7-黄叛-死了.ts';
import liuNothingLeft from '../../台词/7-刘心忠-渣都不剩.ts';

export default storySegPicture('7-报丧', seg, soundUrl, [liReportMyDeath, hpDead, liuNothingLeft]);
