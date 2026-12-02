// 7-借刀：画面全在 篇/古城寻卷/借刀/画面.tsx（戏在 借刀/戏/09-借刀.ts）；这段说的台词在这里引句模块（嘴、点头）
import { storySegPicture } from '../../篇/古城寻卷/借刀/画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import hpTakeHimFirst from '../../台词/7-黄叛-先拿下他.ts';
import liuWhyShootIt from '../../台词/7-刘心忠-你射它干什么.ts';
import hpIShotHim from '../../台词/7-黄叛-我射的是他.ts';

export default storySegPicture('7-借刀', seg, soundUrl, [hpTakeHimFirst, liuWhyShootIt, hpIShotHim]);
