// 第 1 场 6-1-1～6-1-4至9 各段的拼段助手：照 段界.ts 的截表（1/120 秒一刻）把各段实际用到的源组件拼起来（engine/段/拼段.tsx）。
// 由各段 画面.tsx / 叠层.tsx 按需只 import 自己用到的源组件传入，避免把 6-1-1（基地小岛）、6-1-2（娜迦/拔刀剑）、
// 6-1-3（起飞）、一镜到底 四个重组件静态捆进同一个桶文件而互相拉起与指纹连坐。
import React from 'react';
import { SegmentStitch, type PictureCut } from '@engine/段/拼段.tsx';
import { clipsOf, CUT_STEPS_PER_SEC, type SegmentId, type SegmentSource } from './段界.ts';

const Empty: React.FC = () => null;
export type Scene1Preloads = Partial<Record<SegmentSource, (fromSec: number, firstFrame: number) => void>>;

export const stitchScene1 = (
  id: SegmentId,
  components: Partial<Record<SegmentSource, React.FC>>,
  preloads: Scene1Preloads = {},
): React.FC => {
  const pieces: PictureCut[] = clipsOf(id).map((c) => {
    const preload = preloads[c.segment];
    return {
      ...c,
      picture: components[c.segment] ?? Empty,
      ...(preload ? { preload: (first: number) => preload(c.从 / CUT_STEPS_PER_SEC, first) } : {}),
    };
  });
  const Comp: React.FC = () => <SegmentStitch cuts={pieces} perSec={CUT_STEPS_PER_SEC} />;
  return Comp;
};
