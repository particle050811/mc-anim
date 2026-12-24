// 她的结界这一刻在哪、多大、多亮 `cageStateAt`：各段的 cageMoves 接成一串（全场.ts），交给 特效/结界轨.ts 算。画线、烧人的火、红光、冲击都从这里取，画在 结界.tsx。
// 收和甩认的是杖尖，杖尖要用骨骼算，所以和 全场.ts 分开放。纯数据、纯函数。
import type { FxLight } from '@库/特效/动态光.tsx';
import { cageBeats, cageLights, cageShocks, cageTrack, type CageAnchors } from '../../特效/结界轨.ts';
import { apollyonAt, cageMoves } from './全场.ts';
import { wandTipAt } from './她的演出.ts';
import { spellSec } from './戏/蓄势.ts';

/** 抽空那一小节全场停住，结界也不转了 */
const anchors: CageAnchors = { her: apollyonAt, wand: wandTipAt, clock: spellSec };
export const cageStateAt = cageTrack(cageMoves, anchors);
const beats = cageBeats(cageMoves, anchors);
/** 甩、罩、收紧那几下喷出来的火和火星：钟换成停拍的那一只，没喷完的跟着定在半空 */
export const stillBeats = beats.map((x) => ({ ...x, sec: spellSec(x.sec) }));
export const cageHits = cageShocks(beats);
export const cageGlow = (t: number): FxLight[] => cageLights(cageStateAt(t), beats, t);
