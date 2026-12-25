// 4 合成（第 20～25 小节）：酒狐把亮着的终端举到镜头前，界面从屏幕上放大出来；点了无尽拔刀剑，身后的世界慢下来、虚掉，深底盖上来，往后一镜到底全是 2D，直到锻造台和四个无尽之锭掉出画框；最后一小节半切到锻冶场，和锻刀段是同一镜。给歌里的秒，画这一刻。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { handoverColor } from '../交料.ts';
import { ChurchFight } from '../场景.tsx';
import { SmithyShot } from '../锻刀/锻冶场.tsx';
import { span } from './缓动.ts';
import { paintJourney } from './一镜.ts';
import { beatOf, covered, cue, slowed } from './时刻.ts';
import { flowAtlas } from './贴图.ts';
import { FlowCanvas } from './画布.tsx';
import { pinned, screenCorners, type Point } from './面板.ts';
import { terminalSheet } from './终端.ts';

const { x, y, w, h, scale } = terminalSheet, [wide, high] = [w * scale, h * scale];
const flatCorners: readonly [Point, Point, Point, Point] = [[x, y], [x + wide, y], [x + wide, y + high], [x, y + high]];
/** 界面从第几拍起离开手里那块屏幕，到第几拍铺满：终端往镜头前递的那股劲还没停就接上 */
const openFrom = 0.1, openBy = 0.42;
const panelTransform = (t: number, u: number) => {
  const k = smoothstep01(span(u, openFrom, openBy)), from = screenCorners(slowed(t));
  return pinned(x, y, wide, high, flatCorners.map((p, i): Point => [lerp(from[i]![0], p[0], k), lerp(from[i]![1], p[1], k)]) as unknown as typeof flatCorners);
};

export const Synthesis: React.FC<{ t: number }> = ({ t }) => {
  const u = beatOf(t), far = smoothstep01(span(u, openFrom + 0.08, openBy + 0.1));
  if (u >= cue.smithy) return <AbsoluteFill style={{ background: handoverColor }}><SmithyShot t={t} /></AbsoluteFill>;
  return (
    <AbsoluteFill style={{ background: handoverColor }}>
      {u < covered && <AbsoluteFill style={{ filter: far > 0 ? `blur(${(2.5 * far).toFixed(2)}px) brightness(${(1 - 0.3 * far).toFixed(3)})` : undefined }}><ChurchFight t={slowed(t)} /></AbsoluteFill>}
      {u >= 0 && <AbsoluteFill style={u < openBy ? { transformOrigin: '0 0', transform: panelTransform(t, u) } : undefined}><FlowCanvas atlas={flowAtlas()} paint={(g) => paintJourney(g, u)} /></AbsoluteFill>}
    </AbsoluteFill>
  );
};
