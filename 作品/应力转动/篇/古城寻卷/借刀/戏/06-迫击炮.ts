// 6-迫击炮：占位（承组正在重写）。纯函数。
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { handoffB2 } from './交接.ts';
import type { Beat, HuangPanState, LiuState, LiYingState } from './类型.ts';

export const endA = 9;
export const liYingAt = (_a?: number): LiYingState => ({ pose: placePose(poses.guard, handoffB2.liYing, 0), blade: sheathed });
export const huangPanAt = (_a?: number): HuangPanState => ({ pose: placePose(poses.rest, handoffB2.huangPan, 0) });
export const liuAt = (_a?: number): LiuState => ({ pose: placePose(poses.rest, handoffB2.liuXinzhong, 0) });
export const standoff = { li: handoffB2.liYing, liu: handoffB2.liuXinzhong, hp: handoffB2.huangPan, shield: { at: handoffB2.liuXinzhong, dir: [1, 0, 0] as [number, number, number], sec: 0, fade: 0 } };
export const beat: Beat = { key: '6-迫击炮', liYing: liYingAt, huangPan: huangPanAt, liuXinzhong: liuAt, shots: [{ name: '占位', t0: 0, t1: 99, cam: () => ({ pos: [handoffB2.liYing[0] + 4, handoffB2.liYing[1] - 4, handoffB2.liYing[2] + 2], tgt: handoffB2.liYing, lens: 20 }) }] };
