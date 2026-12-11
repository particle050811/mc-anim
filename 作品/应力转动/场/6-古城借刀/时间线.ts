// 6-古城借刀 的场时间线：古城借刀前 7 段（6-古城无声 到 6-第四声）。事件、段界都从 篇/古城寻卷/借刀/ 的故事时钟换算（场表.ts）；场声音见 声音.ts。纯模块。
import { defineSceneTimeline } from '@engine/段/窗口段.ts';
import { sceneDuration, sceneEvents } from '../../篇/古城寻卷/借刀/场表.ts';
import { sceneSounds } from '../../篇/古城寻卷/借刀/声音.ts';

export default defineSceneTimeline({ scene: '6-古城借刀', events: sceneEvents('6-古城借刀'), duration: sceneDuration('6-古城借刀'), sound: () => sceneSounds('6-古城借刀') });
