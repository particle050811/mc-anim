// SRParasites 1.10.9 的 ModelNuuh、ModelInfCow.func_78087_a，取原类的 0、1、2 三种地面姿态。
// 输入沿用原版模型参数。站定把 limbSwingAmount 置 0，ageInTicks 持续推进，独立保留组织起伏。
// 这里只算关节。镜头调度的位移、转身、飞散、场景缩放留在外层。直接使用 MathHelper 的动作走项目查表，ModelSRP 的摆动保留 Math.cos。
import { mthCos } from '@engine/anim/关键帧动画.ts';
import type { PartPose } from '@engine/model/实体模型.tsx';

type Gait = {
  ageInTicks: number;
  limbSwing?: number;
  limbSwingAmount?: number;
  status?: 0 | 1 | 2;
  still?: boolean;
};
type Pose = Record<string, PartPose>;
const { cos } = Math;

// ModelSRP 的短参数 swingX/Y 重复乘了两次步幅，带相位的长参数版只乘一次。
// moveY 和 pop 的 offset 按格给，EntityModel 接收的是加上静态枢轴后的绝对像素坐标。
const rows = ['M', 'L', 'R', 'LL', 'RR', 'LLL', 'RRR', 'LLLL', 'RRRR'];
const joints = [1, 2, 3, 4, 7, 9];

export function manglerPose({
  ageInTicks: ticks, limbSwing = 0, limbSwingAmount = 0, status = 0, still = false,
}: Gait): Pose {
  const amount = still ? 0 : limbSwingAmount;
  const cycle = limbSwing * (status === 2 ? .72 : .54);
  const gain = status === 2 ? .5 : .4;
  const sweep = 1.5 * gain * amount * amount * cos(cycle);
  const lift = gain * amount * cos(cycle + 1);
  const pose: Pose = {
    mainbody: { offset: [0, 14 + 16 * .02 * amount * cos(cycle * 2), -5] },
  };
  for (const pair of ['F', 'M', 'B']) {
    const sign = pair === 'M' ? 1 : -1;
    pose[`joint${pair}LLX`] = { rot: [0, sign * sweep, 0] };
    pose[`joint${pair}RLX`] = { rot: [0, sign * sweep, 0] };
    pose[`joint${pair}LLY`] = { rot: [0, 0, -sign * lift] };
    pose[`joint${pair}RLY`] = { rot: [0, 0, sign * lift] };
  }
  const pulse = status === 0 ? .05 * cos(ticks * .1) : .08 * cos(ticks * .8);
  for (const row of rows) {
    const positive = row === 'M' || row.length % 2 === 0;
    const bias = status === 0 ? 0 : row.length === 1 && row !== 'M' ? .2 : .1;
    const bend = bias + (positive ? pulse : -pulse);
    for (const index of joints) pose[`hjoint${row}_${index}`] = { rot: [bend, 0, 0] };
  }
  return pose;
}

export function assimilatedCowPose({
  ageInTicks: ticks, limbSwing = 0, limbSwingAmount = 0, status = 0, still = false,
  netHeadYaw = 0, headPitch = 0,
}: Gait & { netHeadYaw?: number; headPitch?: number }): Pose {
  const amount = still ? 0 : limbSwingAmount;
  const run = status === 2;
  const rate = status === 0 ? 2 : status === 1 ? 2.5 : 1.5;
  const cycle = limbSwing * .3 * rate;
  const step = rate * amount * amount * cos(cycle);
  const bob = run ? -.08 * cos(cycle) : .05 * cos(cycle * 2);
  const front = (phase: number) => -.9 * amount * cos(cycle + phase);
  const back = (phase: number) => amount * (1.05 * cos(cycle + phase) + .4);
  const f=Math.fround;
  const atAge=(frequency:number,amplitude:number)=>f(mthCos(f(f(ticks)*f(frequency)))*f(amplitude));
  const a = 16 * atAge(.0998,.0215);
  const b = 16 * atAge(.19112,.0261);
  const c = 16 * atAge(.27955,.0262);
  const d = 16 * atAge(.35222,.0265);
  return {
    mainbody: {
      offset: [0, 12.1 + 16 * amount * bob, 0],
      rot: [run ? -.24 * amount * cos(cycle + .8) : 0, 0, 0],
    },
    // 头部输入单位为度。原类直接乘 .016。
    jointH: { rot: [.016 * headPitch, .016 * netHeadYaw, 0] },
    jointM: { rot: [status === 0 ? atAge(.2,.1) : atAge(.5,.2), 0, 0] },
    jointFLL: { rot: [run ? front(.5) : step, 0, 0] },
    jointFRL: { rot: [run ? front(-.5) : -step, 0, 0] },
    jointBLL: { rot: [run ? back(-.5) : -step, 0, 0] },
    jointBRL: { rot: [run ? back(.5) : step, 0, 0] },
    popX1: { offset: [3 + d, 1, 5] },
    popX2: { offset: [3 + a, 2.8, 5] },
    popX3: { offset: [3 + b, 5.3, .3] },
    popX4: { offset: [-3 + c, 2.3, 1.3] },
    popX5: { offset: [-3 + a, 4.1, .5] },
    popY1: { offset: [2.4, 6 + d, -.6] },
    popY2: { offset: [1.2, -1 + a, 4.3] },
  };
}
