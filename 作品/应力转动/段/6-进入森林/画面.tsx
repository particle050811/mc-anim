// 6-1-1 进入森林：照 6-1/段界.ts 的截拼，只引本段用到的 6-1-1 进入森林；
// 声音照 段.ts 的 cue 和 声音地址.生成.ts（anim cues 生成）同一遍出。
import { definePicture } from '@engine/段/段画面.tsx';
import { stitchScene1 } from '../../场/6-暮色森林/6-1/分段.tsx';
import { EnterForest } from '../../场/6-暮色森林/6-1-1/进入森林.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

export default definePicture(seg, soundUrl, stitchScene1('6-1-1', { '6-1-1': EnterForest }));
