// 第二镜（教堂里，亚波伦望向门外）用哪一版：换版只改 hallCut 这一行。几版依次放一遍看 核对/开头亚波伦。
import type { HallCut } from './殿内-共用.ts';
import { chanting } from './殿内-仪式.ts';
import { dragging } from './殿内-拖人.ts';
import { enthroned } from './殿内-等人.ts';
import { peeking } from './殿内-偷看.ts';

export const hallCuts = { 甲: dragging, 乙: enthroned, 丙: peeking, 丁: chanting } as const satisfies Record<string, HallCut>;
export const hallCut: HallCut = hallCuts.甲;
