// 对峙三镜（S05～S07）里主角的反应：敌人砸地、吼、滚到脚边，它都得有个反应，不能只在前面跟着拍子歪。
// 写法同敌人（戏.ts）：第几拍到什么姿势。底下还垫着原来的左右歪，groove 是剩几成。
import { facePose, type GolemPose } from '../角色/姿势.ts';
import { beatIn, perform, type Cue } from './戏.ts';

export type HeroAct = {
  groove: number;
  /** 身子往前倾几度（负的是后仰）、往自己左边歪几度 */
  lean: number;
  side: number;
  /** 头：低（正）、往自己左边看、往左歪 */
  nod: number;
  look: number;
  tip: number;
  /** 两条枝条手多抬几度、往前伸几度 */
  armL: number;
  armR: number;
  swing: number;
  /** 离地几米、竖向压扁（负） */
  hop: number;
  squash: number;
};
const rest: HeroAct = { groove: 1, lean: 0, side: 0, nod: 0, look: 0, tip: 0, armL: 0, armR: 0, swing: 0, hop: 0, squash: 0 };
export const heroAct = (film: number, start: number, cues: readonly Cue<HeroAct>[]): GolemPose => {
  const act = perform(rest, cues, beatIn(film, start)), base = facePose(film, { amount: act.groove });
  const { roll = [0, 0, 0], pitch = [0, 0, 0], squash = 0, left = { raise: 0, swing: 0 }, right = { raise: 0, swing: 0 } } = base;
  return {
    roll: [roll[0] + act.side * 0.45, roll[1] + act.side * 0.55, roll[2] + act.tip],
    pitch: [pitch[0] + act.lean * 0.45, pitch[1] + act.lean * 0.55, pitch[2] + act.nod],
    headYaw: act.look,
    squash: squash + act.squash,
    hop: act.hop,
    left: { raise: left.raise + act.armL, swing: left.swing + act.swing },
    right: { raise: right.raise + act.armR, swing: right.swing + act.swing },
  };
};
const jolt = { lead: 0.45, wind: 0, over: 0 }, fall = { lead: 0.48, soft: true };

/** S05：牛吼的时候往后一仰；蹄子砸地，它被震得蹦起来，手甩开；牛逼上来，它往另一边歪着躲，头还朝着牛 */
export const heroVsHerd: readonly Cue<HeroAct>[] = [
  [1, { groove: 0.6, look: -14, tip: 3 }],
  [2, { lean: -9, nod: -7, armL: 16, armR: 20, look: -20 }],
  [3.04, { hop: 0.2, squash: 0.07, armL: 62, armR: 58, lean: 2, nod: 6, look: -8 }, jolt],
  [3.3, { hop: 0, squash: -0.1, armL: 20, armR: 24 }, fall],
  [3.55, { squash: 0 }, fall],
  [4, { side: 9, tip: -9, look: -30, lean: -5, nod: -5, armL: 6, armR: 34 }],
];
/** S06：跟着大肉块吸气的风往前栽，手也被吸过去；吼出来那一下整个往后掀；咬上以后直起来 */
export const heroVsGiant: readonly Cue<HeroAct>[] = [
  [1, { groove: 0.6, lean: 3 }],
  [2, { lean: 8, nod: 3, swing: 26, armL: 10, armR: 10 }, { lead: 1.1, soft: true }],
  [2.86, { lean: 13, nod: 5, swing: 52, armL: 18, armR: 18 }, { lead: 1.1, soft: true }],
  [3.05, { lean: -15, nod: -9, swing: -46, armL: 56, armR: 50, squash: -0.07 }, { lead: 0.45, wind: 0, over: 0.07 }],
  [3.6, { lean: -11, armL: 42, armR: 38, squash: 0 }, fall],
  [4.05, { lean: -3, nod: -3, swing: 0, armL: 10, armR: 12 }],
];
/** S07：它们歪头，它也跟着歪；第 3 拍被掉头吓一跳；头滚到脚边，它低头看，往旁边让半步 */
export const heroVsVictims: readonly Cue<HeroAct>[] = [
  [1, { groove: 0.5, tip: -15 }],
  [2, { tip: 17, look: 6 }],
  [3.06, { hop: 0.12, squash: 0.06, tip: 0, lean: -8, nod: -5, look: -16, armL: 46, armR: 50 }, jolt],
  [3.32, { hop: 0, squash: -0.07, armL: 24, armR: 28 }, fall],
  [4.1, { side: 8, lean: 3, nod: 15, look: -34, tip: -8, armL: 34, armR: 4, squash: 0 }],
];
