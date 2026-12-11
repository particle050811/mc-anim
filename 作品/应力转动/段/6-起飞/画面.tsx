// 6-1-3 起飞：照 6-1/段界.ts 的截拼，只引本段用到的 6-1-2 斩娜迦与 6-1-3 起飞；
// 声音照 段.ts 的 cue 和 声音地址.生成.ts（anim cues 生成）同一遍出。
import React from 'react';
import { definePicture } from '@engine/段/段画面.tsx';
import { stitchScene1 } from '../../场/6-暮色森林/6-1/分段.tsx';
import { NagaBlockout } from '../../场/6-暮色森林/6-1-2/娜迦参考模型.tsx';
import { official } from '../../场/6-暮色森林/6-1-2/动作改进.ts';
import { TakeOff } from '../../场/6-暮色森林/6-1-3/起飞.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Naga: React.FC = () => <NagaBlockout {...official} />;
export default definePicture(seg, soundUrl, stitchScene1('6-1-3', { '6-1-2': Naga, '6-1-3': TakeOff }));
