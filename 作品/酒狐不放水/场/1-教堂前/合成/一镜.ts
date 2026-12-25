// 2D 那一镜从头到尾（纯函数）：给拍数（从第 20 小节第一拍算起，0～24），把这一刻该画的都交给画笔。01～02 的界面后面还是三维世界；深底盖上来以后一镜到底，直到锻造台和四个锭掉出画框，切到锻冶场。
import { smoothstep01 } from '@engine/core/数学.ts';
import { hex, type Brush } from './笔.ts';
import { flash, span } from './缓动.ts';
import { cue } from './时刻.ts';
import { barTop, paintBar, paintOrdering, startButton } from './终端.ts';
import { paintNight } from './部件.ts';
import { viewAt } from './镜头.ts';
import { night } from './版式.ts';
import { paintTree } from './合成树.ts';
import { paintFarm } from './田.ts';
import { paintSingularities } from './奇点.ts';
import { paintTable } from './转化桌.ts';
import { paintIngotsFrom } from './成锭.ts';

const violet = hex('#1a1234');
/** 合成树那一页的界面：左上角的名字、底栏；最外圈全绿了「开始」才亮，第 8 拍按下去 */
const paintPage = (g: Brush, u: number) => {
  const come = smoothstep01(span(u, 1.8, 2.02)), leave = smoothstep01(span(u, 8.1, 8.42)), y = barTop + 78 * (1 - come + leave);
  if (come <= 0 || leave >= 1) return;
  // 八样料炸开时有光丝从标题底下过，垫一块底
  g.box(5, 5, 27 + g.textWidth('合成树') * (8 / 3), 49, night, 0.88 * come * (1 - leave));
  g.text('合成树', 16, 16, 8 / 3, hex('#e6def5'), 0, come * (1 - leave));
  // 没有光标：到点「开始」自己按下去，弹回来，亮一圈
  const [bx, by] = startButton, lit = flash(u - cue.ready, 5) + flash(u - cue.start - 0.1, 6), press = span(u, cue.start - 0.06, cue.start) * (1 - span(u, cue.start + 0.08, cue.start + 0.16));
  paintBar(g, y, u < cue.ready ? 0 : u >= cue.start - 0.06 ? 2 : 1, press);
  if (u >= cue.ready) {
    const w = 68 + 24 * lit - 6 * press, h = 27 + 12 * lit - 3 * press, dy = y - barTop, a = 0.5 + 0.5 * Math.min(1, lit);
    for (const [x0, y0, x1, y1] of [[-w, -h, w, -h + 2.667], [-w, h - 2.667, w, h], [-w, -h, -w + 2.667, h], [w - 2.667, -h, w, h]] as const) g.box(bx + x0, by + dy + y0, bx + x1, by + dy + y1, [1, 1, 1], a, 1.1);
    g.box(bx - 66, by + dy - 26, bx + 66, by + dy + 26, [1, 1, 1], 0.75 * flash(u - cue.start - 0.08, 7), 1.1);
  }
};
export const paintJourney = (g: Brush, u: number) => {
  const view = viewAt(u), dark = smoothstep01(span(u, cue.tree, cue.blade - 0.03));
  // 底的明暗：停拍那一下最亮，锭成了以后慢慢沉回交接的纯色
  if (dark > 0) paintNight(g, u, view, 1 + 0.5 * flash(u - cue.one, 1.2), dark, violet);
  if (u < 2.1) { if (u >= cue.blade - 0.1) paintTree(g, u, view); paintOrdering(g, u); if (dark > 0) paintPage(g, u); return; }
  if (u < cue.away) {
    if (u >= cue.detach - 0.1 && u < cue.grid + 0.1) paintFarm(g, u, view);
    // 塞格子那几拍只看格子，树等二十七颗开始转了再慢慢亮回来
    if (u < 9.6) paintTree(g, u, view);
    else if (u > cue.back) { g.veil(span(u, cue.back, cue.back + 0.35)); paintTree(g, u, view); g.pop(); }
    paintSingularities(g, u, view);
    paintTable(g, u, view);
  } else paintIngotsFrom(g, u);
  paintPage(g, u);
};
