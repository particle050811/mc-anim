// 2-基地 的场时间线：结算。先是尖啸方尖碑激活，再起舞曲，跳完就是片尾。舞的时长照上一部那支短舞（14.1 秒）。纯模块。
import { defineSceneTimeline } from '@engine/段/窗口段.ts';
import { danceEndSec, musicInSec } from '@库/角色/亚波伦/动作/忘情牛肉面时长.ts';

const danceAt = 2.6, endAt = danceAt + danceEndSec;
/** 舞曲第几拍 → 场里第几秒：量出来一分钟 130 拍，第一拍就是起跳那一下 */
export const beatAt = (n: number) => danceAt + (n * 60) / 130;
/** 埋着的那位的翅膀：startle 吓醒炸开；tries 几回想把自己拔出来，hits 是翅膀往下扇到底的时刻，peakDb 是声音多大（切到她的那一镜最响）；giveUp 认命 */
export const buriedWings: { startle: number; tries: readonly { hits: readonly number[]; peakDb: number }[]; giveUp: number } = {
  startle: 1.46,
  tries: [{ hits: [2.12], peakDb: -13 }, { hits: [beatAt(8.5), beatAt(9.5)], peakDb: -12 }, { hits: [beatAt(19), beatAt(20)], peakDb: -19 }, { hits: [beatAt(25.5)], peakDb: -21 }],
  giveUp: beatAt(27),
};
/** 扇翅膀的声音：原版末影龙的，她的小，调高一截；最响的地方在文件里靠后一点，提前放才对得上扇到底那一下 */
const flapSounds = [{ sec: buriedWings.startle, peakDb: -13 }, ...buriedWings.tries.flatMap(({ hits, peakDb }) => hits.map((sec) => ({ sec, peakDb })))]
  .map(({ sec, peakDb }, i) => ({ asset: i % 2 ? '音效/entity.ender_dragon.flap.6' : '音效/entity.ender_dragon.flap.3', 在: { sec: sec - (i % 2 ? 0.07 : 0.1) }, peakDb, name: `翅膀第 ${i + 1} 下`, 速率: 1.45 }) as const);

export default defineSceneTimeline({
  scene: '2-基地',
  duration: endAt,
  events: {
    shriek: { 在: { sec: 0 }, basis: '方尖碑激活' },
    dance: { 在: { sec: danceAt }, basis: '起跳，Agent 取的' },
    end: { 在: { sec: endAt }, basis: '舞跳完就是片尾（用户 12-24：最后那个笑画蛇添足，删）' },
  },
  sound: [
    { asset: '音效/block.sculk_shrieker.shriek.1', 在: { sec: 0.12 }, peakDb: -9, name: '尖啸' },
    // 舞曲文件头 0.24 秒是起拍前的空，提前放，第一拍正好落在起跳上
    { asset: '配乐/结算舞/DreamFunk忘情牛肉面', 在: { sec: danceAt - musicInSec }, loudness: -16, name: '结算曲' },
    ...flapSounds,
  ],
  gainAutomation: [{ target: { names: ['结算曲'] }, points: [{ 在: { sec: endAt - 0.5 }, db: 0 }, { 在: { sec: endAt }, db: -Infinity, curve: 'equalPowerOut' }] }],
});
