// 叠在一起的音效各让一点：打得密的地方几十条音效挤在同一瞬间，加起来会盖过歌。用户在上一部嫌「音乐比音效小、听不出来」，这里照能量算，超过上限的收下去。纯函数。
import type { SceneSound } from './戏/类型.ts';

/** 前后多少秒算叠在一起；叠起来最多多响（各条峰值照能量相加，dB）；超出的部分收掉几成 */
export const crowd = { window: 0.18, ceiling: -11, ratio: 0.9 } as const;
const energy = (db: number) => 10 ** (db / 10);

/** 只管写了 peakDb、写死秒数的音效；配乐和按响度定的底噪不动。单独一条再响也不收，要压它就改它自己的数。loud 是就该盖过歌的那几下（起止秒），里头的不收 */
export const settleCrowd = (sounds: readonly SceneSound[], loud: readonly (readonly [number, number])[] = []): SceneSound[] => {
  const secOf = (s: SceneSound) => ('sec' in s.在 && typeof s.在.sec === 'number' ? s.在.sec : undefined);
  const hits = sounds.flatMap((s) => { const sec = secOf(s); return s.peakDb === undefined || sec === undefined || s.asset.startsWith('配乐/') ? [] : [{ sec, e: energy(s.peakDb) }]; }).sort((a, b) => a.sec - b.sec);
  return sounds.map((s) => {
    const sec = secOf(s);
    if (s.peakDb === undefined || sec === undefined || s.asset.startsWith('配乐/') || loud.some(([a, z]) => sec >= a && sec <= z)) return s;
    let sum = 0, count = 0;
    for (const h of hits) { if (h.sec < sec - crowd.window) continue; if (h.sec > sec + crowd.window) break; sum += h.e; count++; }
    const over = 10 * Math.log10(sum) - crowd.ceiling;
    return count < 2 || over <= 0 ? s : { ...s, peakDb: Math.round((s.peakDb - crowd.ratio * over) * 10) / 10 };
  });
};
