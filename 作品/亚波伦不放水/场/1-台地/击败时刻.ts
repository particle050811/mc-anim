// 第 5 幕（击败）的纯时刻、拍点与死亡界面光标（不引齐放拍、法术元表、地形布局，段/5-击败/段.ts 排声音只引这里）。纯模块。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { slowExtraSec } from './开盘拍.ts';
import timeline from './时间线.ts';

const events = timeline.events;
/** 本幕开头（编排的钟，现身后几秒的世界秒，比片上慢第 2 幕的 慢放多出）：他死的那一刻 */
export const actStart = events.volleyDone.sec - events.yaBoLunAppears.sec - slowExtraSec;
export const actDur = events.defeatDone.sec - events.volleyDone.sec;
export const secAt = (s: number) => actStart + s;

export const shotStart = { fall: 0, deathScreen: 1.8, landing: 5.3 } as const;
export const landingShotDur = 2.3;
if (Math.abs(actDur - shotStart.landing - landingShotDur) > 1e-6) throw new Error('击败幕长与三镜时长不符');

/** 754e4e4c：现身后 2.8 + 5.4 + 11.25 秒切到击败。姿势、浮动和头发仍采样这口钟，不受前幕重剪影响。 */
export const v6Start = 19.45;
export const performanceClock = (worldSec: number) => v6Start + (worldSec - actStart);

export const yaBoLunBeats = {
  dashStart: 0.35,
  dashDur: 0.45,
  retractPoseSec: 7 / 60,
  descendStart: shotStart.landing + 0.45,
  descendSec: 0.25,
  /** 落地后带着劲往前滑到站住 */
  glideSec: 0.6,
} as const;
export const landSec = secAt(yaBoLunBeats.descendStart + yaBoLunBeats.descendSec);
export const standStillSec = landSec + yaBoLunBeats.glideSec;

// ── 死亡界面的光标（GUI 像素，界面 480 × 270 = 库/界面/战斗界面.tsx 的 guiScale，5-02 镜内秒）：打开时原版把鼠标放在窗口正中；20 刻后按钮能按，移到「重生」上，幕末前点下去 ──
// 「重生」在 (140～340, 139～159)：正中 (240, 135) 在它上沿外面一点，往下挪进去（界面 640 × 360 时正中本来就在按钮里，是往上挪 10）
export const cursorMove = { start: [240, 135] as const, dest: [246, 148] as const, moveStart: 1.35, moveSec: 0.45, points: 2.6 };
export const cursorAt = (shotSec: number): readonly [number, number] => {
  const u = smoothstep01(clamp01((shotSec - cursorMove.moveStart) / cursorMove.moveSec));
  return [lerp(cursorMove.start[0], cursorMove.dest[0], u), lerp(cursorMove.start[1], cursorMove.dest[1], u)];
};
