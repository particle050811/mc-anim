// 监守者动作帧（库/生物/监守者动作.ts 的 WardenMoveFrame：跳扑、横扫、疾冲、肩撞、音爆这些新动作的 at(秒)）换成戏里的 WardenState。
// 各段 warden(t) 写 wardenStateOf(move.at(t), { hurt, heartbeatTicks })；动作帧里没有的受伤变红、心跳由戏补。纯函数。
import type { WardenMoveFrame } from '@库/生物/监守者动作.ts';
import type { WardenState } from './类型.ts';

export const wardenStateOf = (f: WardenMoveFrame, extra: Pick<WardenState, 'hurt' | 'heartbeatTicks' | 'hidden'> = {}): WardenState => {
  const { sec, walkCycle, headYaw, headPitch, tendril, layer, animGain, 吼叫, 嗅, 攻击, 音爆, 钻出, 挖地 } = f.props;
  return { p: f.p, yaw: f.entityYaw, sec, anims: { 吼叫, 嗅, 攻击, 音爆, 钻出, 挖地 }, walkCycle, headYaw, headPitch, tendril, layer, animGain, ...extra };
};
