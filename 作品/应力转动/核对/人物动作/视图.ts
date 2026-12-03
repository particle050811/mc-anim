// 核对-人物动作的视图表：古城场子里（借刀/地点.ts 的 arena）摆疾跑、跑跳、各人招式、受击，一个视图一个动作，按 sequenceViews 一个接一个排在时间上。纯数据 + 纯函数。
// 每个视图给：机位（随视图里的秒变，跟拍）、这一刻场上的人（姿势、刀、弓、杖、侧倾）、接触表要取的几帧（视图里的帧号，60 帧）。
// 只给 Agent 和用户看动作幅度、节奏（交卷的接触表从这里出），不进成片。
import { sequenceViews } from '@engine/段/核对段.ts';
import type { View } from './场地.ts';
import { locomotionViews } from './视图-跑跳.ts';
import { moveViews } from './视图-招式.ts';
import { hitViews } from './视图-受击.ts';
import { compareView } from './视图-对比.ts';

export type { View, Actor, Who } from './场地.ts';
export const views: readonly View[] = [...locomotionViews, ...moveViews, ...hitViews, compareView];
export const timeline = sequenceViews(views);
