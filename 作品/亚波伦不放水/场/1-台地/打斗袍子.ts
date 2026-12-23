// 第 1～5 幕她身上的袍子布料（库/角色/亚波伦/袍子布料.ts）：段画面从这里拿她这一刻的样子（姿势里已盖上布甩出来的转角）。
// 第 1、2、4 幕是同一口钟（编排-齐放 的 perform 在第 4 幕开头以前就是开盘的），布从现身那一刻一直甩到第 4 幕末，切段不断；
// 第 5 幕换了钟（击败拍.ts 的 performanceClock，开头比第 4 幕末早），从本幕开头另起。
// 目标姿势照各段画面原来的：第 1 幕照动画，第 2、4 幕袍摆让腿（库/角色/亚波伦/空中施法袍摆.ts），第 5 幕只在指向时让。瞬移那一刻是断点。
import { withCastingHem } from '@库/角色/亚波伦/空中施法袍摆.ts';
import { defineRobeCloth } from '@库/角色/亚波伦/袍子布料.ts';
import { actStart as defeatStart } from './击败拍.ts';
import { actStart as openingStart } from './开盘时刻.ts';
import { performAt } from './编排-击败.ts';
import { teleportTick } from './编排-开盘.ts';
import { perform } from './编排-齐放.ts';

const fightRobe = defineRobeCloth({
  start: 0,
  bodyAt: (t) => {
    const { props } = perform.在(t);
    return { ...props, bonePose: t < openingStart ? props.bonePose : withCastingHem(props) };
  },
  breakpoints: [teleportTick],
});
/** 第 1、2、4 幕（编排的钟 = 现身后几秒）她这一刻的属性，给 <娘化亚波伦> */
export const fightGirlAt = fightRobe.dress;

const defeatRobe = defineRobeCloth({
  start: defeatStart,
  bodyAt: (t) => {
    const state = performAt(t);
    const pointing = state.transition.从 === '指向' || state.transition.dest === '指向';
    return { ...state.props, bonePose: pointing ? withCastingHem(state.props) : state.props.bonePose };
  },
});
/** 第 5 幕她这一刻的属性 */
export const defeatGirlAt = defeatRobe.dress;
