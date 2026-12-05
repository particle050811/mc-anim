// 古城借刀的黑暗效果，从尖啸和监守者推出来，戏里不另记（剧本「尖啸以后黑暗效果一阵阵压暗，光才照得出来」）：
// 原版能召唤的尖啸体每叫一声警告，叫完 90 刻（4.5 秒，同监守者钻出）给 40 格内的玩家上 260 刻黑暗（SculkShriekerBlockEntity.tryRespond → Warden.applyDarknessAround）；
// 监守者在场时每 120 刻给 20 格内的玩家补一次（剩不到 200 刻就续满），所以它钻出来以后一直黑到片尾。续上的不重新渐入，脉动接着走：几段重叠的并成一段算。
// 镜头不是哪个玩家，按场上的人都吃了算。画面照 库/特效/黑暗效果.tsx 的 darknessLighting 调灯（最暗压到四成）、收雾。纯函数。
import { darknessParams, shriekToDarknessSec } from '@库/特效/黑暗效果.tsx';
import { segmentPlan, segmentSpans } from './时钟.ts';
import { allShrieks } from './戏/全场.ts';

const DURATION_SEC = darknessParams.durationTicks / 20;
/** 叫出监守者的是第几声警告（满 4 声） */
const SUMMON_WARNING = 4;

export type DarkSpan = { start: number; end: number };

const filmEnd = segmentSpans[segmentPlan[segmentPlan.length - 1]!.key].end;
const applied: DarkSpan[] = allShrieks.map((s) => {
  const start = s.story + shriekToDarknessSec;
  return { start, end: s.warning >= SUMMON_WARNING ? filmEnd + DURATION_SEC : start + DURATION_SEC };
});

/** 全场的黑暗段（故事秒，已按重叠并好） */
export const darkSpans: readonly DarkSpan[] = [...applied]
  .sort((a, b) => a.start - b.start)
  .reduce<DarkSpan[]>((out, s) => {
    const last = out[out.length - 1];
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else out.push({ ...s });
    return out;
  }, []);

/** 故事秒 t 在哪一段黑暗里：给 darknessLighting / DarknessEffect 的「效果开始后的秒数」和这一段的时长；不在黑暗里给 undefined */
export const darknessAt = (t: number) => {
  const s = darkSpans.find((d) => t >= d.start && t < d.end);
  return s && { sec: t - s.start, durationSec: s.end - s.start };
};
