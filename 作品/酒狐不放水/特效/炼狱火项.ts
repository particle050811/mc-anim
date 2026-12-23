// 炼狱结界烧人：谁、几时、从哪进来，几时被弹出去。用户 12-23：它是攻击性的结界，不是龟壳。所以平时只有骨架线，有东西进来才从碰到的那一点起火，火舌顺着面往他身上卷，弹出去以后还追着烧一小段。
// 画在 炼狱火.tsx。纯模块。
import type { V3 } from '@engine/core/坐标.ts';
import { vLen, vSub } from '@库/特效/向量.ts';

export type CageBurn = {
  /** 谁：脚底在哪，火往他身上卷、跟着他烧。给画面上看见的那个位置（打击停顿算进去的），不然人定住了火还在往前跑 */
  who: (sec: number) => V3;
  /** 几时碰到结界，从这一刻起火；拿不准用 touchSec 算 */
  sec: number;
  /** 从哪进来：碰到面的那一点。不给就按那一刻他在哪，朝结界中心找最近的面 */
  from?: V3;
  /** 几时被弹出去，或者自己穿出去；lingers 给了就是在里头没了（钻走了） */
  out: number;
  /** 出去以后还追着烧几秒，默认 0.5 */
  chase?: number;
  /** 给了就是人在里头凭空没了：火不追出去，往他刚才站的地方一合，罩子罩着空地自己接着烧这么多秒 */
  lingers?: number;
  /** 多猛，默认 1。一掠而过的、长时间贴身砍的给 0.4～0.6，免得一直满屏是火 */
  power?: number;
  /** 几时猛地一窜：刀砍进去的那几下，线上的火和甩过来的火舌一起蹿高 */
  surges?: readonly number[];
  seed?: number;
};

/** 结界的中心比她的脚底高几格；面离中心几格（面心 4.45、顶点 5.6，取当中） */
export const cageRise = 1.1, cageReach = 4.9;
/** who 从 since 起头一次碰到结界是几时；her 是她的脚底。到 until 都没碰到就是 undefined */
export const touchSec = (who: (sec: number) => V3, her: (sec: number) => V3, since: number, until: number): number | undefined => {
  for (let t = since; t <= until; t += 1 / 240) if (vLen(vSub(who(t), her(t))) < cageReach) return t;
  return undefined;
};
