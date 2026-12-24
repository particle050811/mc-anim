// 六柱自己要写的声音（纯数据）：陨石、黑光束、火龙卷、刀气、砸第五根那一下。柱子断、砸地、脚步、幻影剑、打中都自动有（自动声.ts、动作声.ts），这里不重复写。
import { onGround } from './交接.ts';
import type { Cast, SceneSound } from './类型.ts';
import { cue } from './六柱-走位.ts';

/** 黑光束画在 六柱-画面.tsx（起点要跟着杖尖走），这里只留施法和声音 */
export const casts: readonly Cast[] = [{ id: 'corruption', sec: cue.beam, target: onGround([54, -142.8, 0]), seed: 173, end: cue.beam + 0.012, loud: true }];
export const sounds: readonly SceneSound[] = [];
