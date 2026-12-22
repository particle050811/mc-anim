// 1-风雪葬肉山 场时间线：全片一条，切点全落在配乐 BAIXO XEQUE 的拍上（手书/节拍.ts），事件名对着分镜的镜头。
// 幕：漫行（1–4 小节）｜对峙（5–12，高潮一）｜双果（13–16，间奏）｜决战（17–22，高潮二，两拍一切）｜埋葬（23–24）｜雪山尾声（25 小节起，留到配乐之后约 3 秒风声）。
import { defineSceneTimeline } from '@engine/段/窗口段.ts';
import { beatAt, filmSec } from '../../手书/节拍.ts';

const cut = (bar: number, beat: number, basis: string) => ({ 在: { sec: beatAt(bar, beat) }, basis });

const bank = '音效/雪傀儡泰坦/';
/** 原版鞘翅飞行的风声，十秒一圈 */
const wind = '音效/item.elytra.flying';
const hit = (asset: string, name: string, sec: number, peakDb: number) => ({ asset: `${bank}${asset}`, name, 在: { sec }, peakDb });
/** 漫行每拍一步：雪地到第 2 小节，之后踩在血肉上 */
const walk: readonly (readonly [number, number, string])[] = [1, 2, 3, 4].flatMap((bar) => [1, 2, 3, 4].map((beat) => [bar, beat, `${bar < 3 ? 'block.snow.step' : 'biomancy.flesh_block.step'}.${beat}`] as const));

export default defineSceneTimeline({
  scene: '1-风雪葬肉山',
  duration: filmSec,
  events: {
    filmStart: { 在: { sec: 0 }, basis: '开头 0.26 秒纯白，第 1 拍落进雪原' },
    cleanSnow: cut(1, 1, 'S01 净雪'),
    firstVeins: cut(2, 1, 'S02 初染'),
    corroded: cut(3, 1, 'S03 侵蚀'),
    deepFlesh: cut(4, 1, 'S04 深处'),
    fleshHerd: cut(5, 1, 'S05 肉畜：高潮一第一下'),
    fleshBlobs: cut(6, 1, 'S06 肉块'),
    fallenKin: cut(7, 1, 'S07 同类'),
    eyeOpens: cut(8, 1, 'S08 睁眼'),
    mountainReveal: cut(9, 1, 'S09 血肉巨山'),
    lookUp: cut(10, 1, 'S10 仰视'),
    oneSnowball: cut(11, 1, 'S11 一颗雪球'),
    fleshWave: cut(12, 1, 'S12 血浪'),
    waveHit: cut(12, 3, 'S12 血浪砸下'),
    crevice: cut(13, 1, 'S13 裂缝：间奏'),
    twoFruits: cut(14, 1, 'S14 双果'),
    eating: cut(15, 1, 'S15 吃下'),
    eyesLit: cut(16, 1, 'S16 亮眼'),
    titanReveal: cut(17, 1, 'S17 泰坦：高潮二第一下'),
    faceOff: cut(18, 1, 'S18a 对峙'),
    iceRing: cut(18, 3, 'S18b 环冰'),
    impaled: cut(19, 1, 'S19a 扎满'),
    entangled: cut(19, 3, 'S19b 缠臂'),
    waveClash: cut(20, 1, 'S20a 对撞'),
    beamPush: cut(20, 3, 'S20b 光束'),
    snowSigil: cut(21, 1, 'S21a 雪阵'),
    lancePierce: cut(21, 3, 'S21b 贯穿'),
    overload: cut(22, 1, 'S22a 过载'),
    armBlown: cut(22, 3, 'S22b 炸断'),
    oneArmed: cut(23, 1, 'S23a 独臂'),
    embrace: cut(23, 3, 'S23b 抱住'),
    skyFalls: cut(24, 1, 'S24a 天塌'),
    buried: cut(24, 3, 'S24b 埋葬'),
    snowMountain: cut(25, 1, 'S25 雪山'),
    filmEnd: { 在: { sec: filmSec }, basis: '风声收尾' },
  },
  // 配乐是主角，音效只压在切点和重击上，比配乐低一截；风声从泰坦现身响到片尾，配乐收了它还在
  sound: [
    { asset: '配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE', name: '主配乐', 在: 'filmStart', end: 'filmEnd', loudness: -15 },
    ...walk.map(([bar, beat, step], i) => hit(`${step}`, `脚步${i + 1}`, beatAt(bar, beat), i < 4 ? -19 : -16)),
    hit('biomancy.entity.flesh_blob.ambient.2', '远处牛叫', beatAt(2, 3), -17),
    hit('biomancy.entity.flesh_blob.ambient.1', '酸液池', beatAt(3, 2), -17),
    hit('biomancy.entity.flesh_blob.growl', '肉畜低吼', beatAt(5), -9),
    hit('biomancy.flesh_block.break.3', '大肉块张嘴', beatAt(6, 3), -9),
    hit('biomancy.flesh_door.open.1', '同类歪头', beatAt(7), -12),
    hit('biomancy.flesh_door.open.2', '肉墙裂缝', beatAt(8, 2), -9),
    hit('entity.warden.sonic_boom.1', '巨眼睁开', beatAt(8, 3), -8),
    hit('entity.warden.roar.1', '巨山现身', beatAt(9), -7),
    hit('entity.snowball.throw', '甩出雪球', beatAt(11), -9),
    hit('block.snow.break.2', '雪球打中', beatAt(11, 2), -10),
    hit('biomancy.flesh_block.break.1', '血浪压下', beatAt(12), -9),
    hit('entity.generic.explode.1', '血浪砸中', beatAt(12, 3), -5),
    hit('entity.generic.eat.1', '第一口', beatAt(15), -9),
    hit('entity.generic.eat.2', '第二口', beatAt(15, 3), -7),
    hit('block.glass.break.1', '左眼亮', beatAt(16) + 0.12, -16),
    hit('block.glass.break.2', '右眼亮', beatAt(16, 2), -14),
    hit('entity.lightning_bolt.thunder.1', '泰坦现身', beatAt(17), -4),
    // 暴风雪垫两层：低的一层是整片天的轰鸣，高的一层是贴着耳边刮；雪山一出来只剩一层远远的风
    { asset: wind, name: '暴风低', 在: { sec: beatAt(16, 4) }, end: 'snowMountain', 循环: true, 速率: 0.62, loudness: -21, fadeOutSec: 0.3 },
    { asset: wind, name: '暴风高', 在: 'titanReveal', end: 'snowMountain', 循环: true, 速率: 1.25, loudness: -25, fadeOutSec: 0.3 },
    { asset: wind, name: '山顶的风', 在: 'snowMountain', end: 'filmEnd', 循环: true, 速率: 0.8, loudness: -26, fadeOutSec: 1.6 },
    hit('entity.warden.roar.3', '两边对峙', beatAt(18, 2), -9),
    hit('block.glass.break.3', '冰锥凝成', beatAt(18, 3), -9),
    hit('entity.generic.explode.2', '冰锥扎进巨山', beatAt(19), -5),
    hit('block.glass.break.1', '冰锥再进一截', beatAt(19, 2), -7),
    hit('biomancy.flesh_block.hit.2', '触手缠住', beatAt(19, 3), -7),
    hit('block.glass.break.2', '触手冻碎', beatAt(19, 4), -6),
    hit('entity.generic.explode.3', '两浪对撞', beatAt(20), -4),
    hit('block.snow.break.3', '雪浪压过去', beatAt(20, 2), -8),
    hit('entity.warden.sonic_boom.2', '品红光束', beatAt(20, 3), -6),
    hit('block.snow.break.4', '顶着往前', beatAt(20, 4), -8),
    hit('item.totem.use', '雪阵展开', beatAt(21), -9),
    hit('entity.lightning_bolt.thunder.2', '冰枪贯穿', beatAt(21, 3), -4),
    hit('block.glass.break.3', '裂纹爬开', beatAt(21, 4), -8),
    hit('entity.wither.spawn', '核心过载', beatAt(22), -9),
    hit('entity.generic.explode.4', '炸断右臂', beatAt(22, 3), -3),
    hit('block.snow.break.1', '晃了一下', beatAt(22, 4), -9),
    hit('entity.warden.roar.5', '巨山又睁眼', beatAt(23), -10),
    hit('block.snow.step.3', '倒向巨山', beatAt(23, 2), -9),
    hit('block.glass.break.2', '霜爬上眼珠', beatAt(23, 4), -8),
    hit('entity.lightning_bolt.thunder.3', '天塌', beatAt(24), -4),
    hit('block.snow.break.4', '最后一条缝合上', beatAt(24, 4), -6),
  ],
});
