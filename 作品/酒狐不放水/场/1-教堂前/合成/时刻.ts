// 合成那一段的时刻（纯数据）：画面和声音都从这里取。时间是歌里的秒，b(小节, 拍)。
import { barAt as b, beatGrid } from '../../../配乐/雨爱.ts';

/** 下单：掏出终端、点搜索框、一个字一个字打（一拍五个字）、点催化剂、数量填 4、填 44、点「下一步」、点「开始」。点都在拍子上 */
export const terminal = { opened: b(20, 0.4), search: b(20, 1), typed: [b(20, 1.12), b(20, 1.72)], picked: b(20, 2), amount: [b(20, 2.6), b(20, 3)], next: b(20, 4), start: b(20, 5) } as const;
/** 按下「开始」过一拍，画面压扁成 2D */
export const flattenAt = b(21, 2);
/** 2D 那一镜自己的钟：压扁那一下是 0，一拍走 1；按下「开始」是 -1，第 22、23、24、25、26 小节第一拍是 2、6、10、14、18 */
export const flatBeat = (t: number) => (t - flattenAt) / beatGrid.beatSec;
/** 按下「开始」以后，三维世界慢下来，等着被压扁 */
export const slowed = (t: number) => (t < terminal.start ? t : terminal.start + 0.12 * (t - terminal.start));
