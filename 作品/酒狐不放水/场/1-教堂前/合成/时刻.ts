// 合成那一段的时刻（纯数据）：画面和声音都从这里取。时间是歌里的秒，b(小节, 拍)。
import { barAt as b, beatGrid } from '../../../配乐/雨爱.ts';

/** 4-01 终端：打开、打字、点物品、填 44、下一步、开始。一拍点一下 */
export const terminal = { opened: b(20, 0.4), typed: [b(20, 0.8), b(20, 1.8)], picked: b(20, 2), amount: [b(20, 2.6), b(20, 3)], next: b(20, 4), start: b(20, 5) } as const;
/** 按下「开始」以后，画面从教堂前换成 2D */
export const flattenAt = b(21, 2);
/** 一共要 44 颗催化剂：一个无尽锭 11 颗，拔刀剑要 4 个锭 */
export const catalysts = 44;
/** 2D 那一镜自己的钟：压扁那一下是 0，一拍走 1；按下「开始」是 -1，第 22、23、24、25、26 小节第一拍是 2、6、10、14、18 */
export const flatBeat = (t: number) => (t - flattenAt) / beatGrid.beatSec;
/** 按下「开始」以后，三维世界慢下来，等着被压扁 */
export const slowed = (t: number) => (t < terminal.start ? t : terminal.start + 0.22 * (t - terminal.start));
