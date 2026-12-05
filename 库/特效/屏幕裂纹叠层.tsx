// 屏幕放射裂纹 `ScreenCracks`：2D 叠层（放在画布外面那层 AbsoluteFill 里），形状和时间见 屏幕裂纹.ts。打中点用这一帧的机位投到画面上（含震屏）。
// 画法：黑裂纹 + 错开一像素的细白边（原片 8:11.8 的裂纹是黑的、边上反一点光）。--tele 望远不画 2D 叠层。
import React, { useMemo } from 'react';
import { makeCamera, projectToPicture } from '../../engine/core/three换算.ts';
import type { Cam } from '../../engine/core/机位.ts';
import type { HitBurstPlan } from './打中计划.ts';
import { crackLinesAt, crackPattern } from './屏幕裂纹.ts';

export const ScreenCracks: React.FC<{ plans: readonly HitBurstPlan[]; sec: number; cam: Cam; width: number; height: number }> = ({ plans, sec, cam, width, height }) => {
  const withCracks = plans.filter((p) => p.cracks && sec >= p.cracks.sec && sec < p.cracks.sec + p.cracks.durationSec);
  const patterns = useMemo(() => new Map<number, ReturnType<typeof crackPattern>>(), []);
  if (!withCracks.length) return null;
  const camera = makeCamera(cam, width, height);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {withCracks.map((p, i) => {
        const c = p.cracks!;
        const center = projectToPicture(camera, p.at, width, height);
        if (center.depth <= 0) return null;
        const key = c.seed * 1000 + Math.round(c.scale * 100);
        let pattern = patterns.get(key);
        if (!pattern) {
          pattern = crackPattern(c.seed, c.scale);
          patterns.set(key, pattern);
        }
        const { lines, alpha } = crackLinesAt(pattern, sec - c.sec, c.durationSec);
        const wk = c.width ?? 1;
        const toPx = ([x, y]: [number, number]) => `${(center.x + x * height).toFixed(1)},${(center.y + y * height).toFixed(1)}`;
        return (
          <g key={i} opacity={alpha} strokeLinejoin="round" strokeLinecap="round" fill="none">
            {lines.map((l, j) => (
              <polyline key={`w${j}`} points={l.pts.map(toPx).join(' ')} stroke="rgba(255,255,255,0.45)" strokeWidth={Math.max(1, l.width * height * 0.45)} transform="translate(1.2,1.2)" />
            ))}
            {lines.map((l, j) => (
              <polyline key={`b${j}`} points={l.pts.map(toPx).join(' ')} stroke="rgba(6,6,8,0.92)" strokeWidth={Math.max(1.2, l.width * height) * wk} />
            ))}
          </g>
        );
      })}
    </svg>
  );
};
