// 酒狐身上跟着动的东西：长发、侧发、耳朵、尾巴、袖口。身子怎么动是编排给的，这些按最近一小段的速度、加速度和转身往后拖、停下来荡回去。纯函数：只看时间，任意一帧单独算都一样。
import type { V3 } from '@engine/core/坐标.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import type { FoxPose } from './酒狐姿势.ts';

export type FoxMoment = { loc: V3; yaw: number; pose: FoxPose };
/** 这一刻头发、尾巴、耳朵、袖子各转多少。stateAt 给任意一刻的站位；t 场里的秒 */
export const foxFlow = (_stateAt: (t: number) => FoxMoment, _t: number): Record<string, BonePose> => ({});
