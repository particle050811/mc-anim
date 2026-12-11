// 6-1-4至9 穿塔斩首领：照 6-1/段界.ts 的截拼，只引本段用到的 6-1-3 起飞与 一镜到底（不拉 6-1-1 基地小岛、6-1-2 娜迦/拔刀剑）；
// 声音照 段.ts 的 cue 和 声音地址.生成.ts（anim cues 生成）同一遍出。
import React from 'react';
import { definePicture } from '@engine/段/段画面.tsx';
import { preloadBlockMeshes } from '@engine/voxel/方块网格.tsx';
import { stitchScene1 } from '../../场/6-暮色森林/6-1/分段.tsx';
import { TakeOff } from '../../场/6-暮色森林/6-1-3/起飞.tsx';
import { OnerSegment, onerMeshBins } from '../../场/6-暮色森林/一镜到底/画面.tsx';
import { onerSegmentFarView } from '../../场/6-暮色森林/一镜到底/地形视图.ts';
import segment from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Oner: React.FC = () => <OnerSegment start={0} />;
export default definePicture(
  segment,
  soundUrl,
  stitchScene1(
    '6-1-4至9',
    { '6-1-3': TakeOff, '一镜到底': Oner },
    { '一镜到底': (fromSec, firstFrame) => preloadBlockMeshes(onerMeshBins(fromSec, onerSegmentFarView), firstFrame) },
  ),
);
