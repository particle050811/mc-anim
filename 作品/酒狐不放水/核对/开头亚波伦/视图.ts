// 开头第二镜核对：教堂里那一镜的几版依次放一遍，每版从切进教堂放到切走以后半秒，歌和音效跟着重放。纯数据，段.ts 也读。
import { cue } from '../../场/1-教堂前/戏/开头.ts';
import { hallCuts } from '../../场/1-教堂前/戏/殿内.ts';

const fps = 60;
/** 一版放哪几秒（歌里的秒）；对齐到整帧，切口和正片落在同一帧 */
export const span = { from: Math.round(cue.hall * fps) / fps, sec: Math.round((cue.yard - cue.hall + 0.5) * fps) / fps } as const;
export const takes = Object.entries(hallCuts).map(([name, cut], i) => ({ name, cut, start: i * span.sec }));
export const totalSec = takes.length * span.sec;
/** 核对段的第 sec 秒：哪一版、歌里的几秒 */
export const takeAt = (sec: number) => { const i = Math.min(takes.length - 1, Math.floor(sec / span.sec + 1e-6)), take = takes[i]!; return { take, t: span.from + sec - take.start }; };
