// 7-监守者之怒 的场时间线：古城借刀后 7 段（7-监守者钻出 到 7-撤）。事件、段界都从 篇/古城寻卷/借刀/ 的故事时钟换算（场表.ts）。纯模块。
import { defineSceneTimeline } from '@engine/段/窗口段.ts';
import { sceneDuration, sceneEvents } from '../../篇/古城寻卷/借刀/场表.ts';

export default defineSceneTimeline({ scene: '7-监守者之怒', events: sceneEvents('7-监守者之怒'), duration: sceneDuration('7-监守者之怒') });
