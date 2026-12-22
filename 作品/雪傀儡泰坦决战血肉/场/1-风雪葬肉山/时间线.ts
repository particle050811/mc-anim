// 1-风雪葬肉山 场时间线：全片一条，切点全落在配乐 BAIXO XEQUE 的拍上（手书/节拍.ts），事件名对着分镜的镜头。
// 幕：漫行（1–4 小节）｜对峙（5–12，高潮一）｜双果（13–16，间奏）｜决战（17–22，高潮二，两拍一切）｜埋葬（23–24）｜雪山尾声（25 小节起，留到配乐之后约 3 秒风声）。
import { defineSceneTimeline } from '@engine/段/窗口段.ts';
import { beatAt, filmSec } from '../../手书/节拍.ts';

const cut = (bar: number, beat: number, basis: string) => ({ 在: { sec: beatAt(bar, beat) }, basis });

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
  sound: [{ asset: '配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE', name: '主配乐', 在: 'filmStart', end: 'filmEnd', loudness: -15 }],
});
