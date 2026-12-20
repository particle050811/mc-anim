// 6-1-2 斩娜迦：照 6-1/段界.ts 的截拼，只引本段用到的 6-1-1 进入森林与 6-1-2 斩娜迦；
// 声音照 段.ts 的 cue 和 声音地址.生成.ts（anim cues 生成）同一遍出。
import React from 'react';
import { definePicture } from '@engine/段/段画面.tsx';
import { stitchScene1 } from '../../场/6-暮色森林/6-1/分段.tsx';
import { EnterForest } from '../../场/6-暮色森林/6-1-1/进入森林.tsx';
import { NagaBlockout } from '../../场/6-暮色森林/6-1-2/娜迦参考模型.tsx';
import { official } from '../../场/6-暮色森林/6-1-2/动作改进.ts';
import segment from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Naga: React.FC = () => <NagaBlockout {...official} />;
export default definePicture(segment, soundUrl, stitchScene1('6-1-2', { '6-1-1': EnterForest, '6-1-2': Naga }));
