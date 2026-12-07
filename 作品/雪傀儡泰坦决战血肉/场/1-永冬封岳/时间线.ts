// 1-永冬封岳 场时间线（全片 65.40 秒，毫秒级对齐 BAIXO_XEQUE_full.wav 实测节拍：92.426 BPM，BEAT=0.64917s，BAR=2.5967s）：
// - 幕 1 污染漫行（0.000 – 15.195s）：
//   前奏 4 小节（0.275 / 2.875 / 5.470 / 8.070s 白闪卡点切景 + 顿挫敲鼓摇摆）→ 9.74–10.01s 黑屏抽气 → Drop 1 前 2 小节（10.010 / 12.600s 居中背影白光迎敌）；
// - 幕 2 绝境吞果（15.195 – 31.420s）：
//   Drop 1 后 6 小节（每 1 小节 = 2.597s 一张 Live2D 定格关键帧）：15.195s 血肉巨山现世 → 17.795s 2心小雪傀儡仰视 → 20.390s 血肉巨浪压顶定格 → 22.985s 残血净土双神物 → 25.585s/26.880s 2拍快切吞果燃瞳 → 28.180s 纯白雪傀儡泰坦降临定格！
// - 幕 3 暴雪破墙（31.420 – 48.955s）：
//   静谧蓄力 4 小节（31.420s 泰坦孤立白毛风 → 34.020s 血肉巨山咆哮定格 → 36.620s【面板3C】16根巨型冰锥环绕 → 39.210s 燃瞳特写 + 40.88–41.17s 黑屏抽气）
//   → Drop 2 核爆起势 3 小节（41.170s【面板3D】硬切Boss扎满24根冰锥 → 42.460s 胃酸vs雪龙卷同框对轰 → 43.760s 雪崩巨浪撞碎血肉墙同框 → 45.060s 泰坦硬冲吞星紫光同框 → 46.355s/47.010s 1拍极速双切雪拳与紫核 → 47.655s 雪拳砸穿护核骨齿笼同框爆发！）；
// - 幕 4 永冬封山（48.955 – 65.400s）：
//   Drop 2 后 5 小节悲壮高潮（48.955s 零距反噬18触手同框绞杀 → 50.250s/50.900s 1拍双切紫核过载与南瓜裂纹 → 51.550s 紫核爆破断臂定格 → 52.850s 独臂泰坦残立暴雪 → 54.145s 决死扑向紫核 → 55.445s 独臂死抱紫核结霜 → 57.395s 万丈雪穹合围 → 58.690–59.340s 真空暴雪骤停定格 → 59.340s 3帧黑白RGB冲击帧+两波永冬封山定格 → 62.250–65.400s 低音骤断·晴日雪山孤南瓜尾声）！
import { defineSceneTimeline } from '@engine/段/窗口段.ts';

export default defineSceneTimeline({
  scene: '1-永冬封岳',
  events: {
    // 第一幕：污染漫行（0.000 – 15.195s）
    act1Start: { 在: { sec: 0 }, basis: '纯净雪原开场（0.275s 起拍），小雪傀儡精准卡拍顿挫前行' },
    act1Cut2: { 在: { sec: 2.875 }, basis: '前奏第 2 小节白闪硬切：草雪交界爬出暗红恶性脉络' },
    act1Cut3: { 在: { sec: 5.47 }, basis: '前奏第 3 小节白闪硬切：重度血肉山坡与血肉牛羊' },
    act1Cut4: { 在: { sec: 8.07 }, basis: '前奏第 4 小节白闪硬切：血肉荒原与远方三峰血肉巨山' },
    drop1StandOff: { 在: { sec: 10.01 }, basis: 'BAIXO XEQUE Drop 1 第一重鼓（9.74–10.01 黑切）：居中背影圣白光直面血肉僵尸群' },
    drop1Horde: { 在: { sec: 12.6 }, basis: 'Drop 1 第 2 小节白闪硬切：居中背影直面血肉大军围堵' },

    // 第二幕：绝境吞果（15.195 – 31.420s）
    act2Start: { 在: { sec: 15.195 }, basis: 'Drop 1 第 3 小节白闪硬切：三峰 Biomancy 血肉巨山遮天现世' },
    twoHeartsStare: { 在: { sec: 17.795 }, basis: 'Drop 1 第 4 小节：右下角 2 颗红心小雪傀儡仰视巨山名场面定格' },
    fleshWaveClash: { 在: { sec: 20.39 }, basis: 'Drop 1 第 5 小节：26 格血肉巨浪压顶定格（漫画留白省略击飞过程）' },
    findPlants: { 在: { sec: 22.985 }, basis: 'Drop 1 第 6 小节：残血半颗红心跌落最后一片白雪，发现怡人花与阴郁果' },
    eatFruits: { 在: { sec: 25.585 }, basis: 'Drop 1 第 7 小节（2 拍快切）：吃下双神物圣光爆发' },
    eyesIgnite: { 在: { sec: 26.88 }, basis: 'Drop 1 第 7 小节后 2 拍：南瓜头冰蓝霜焰双眸骤燃特写' },
    titanReveal: { 在: { sec: 28.18 }, basis: 'Drop 1 第 8 小节白闪炸裂：30 格纯白雪傀儡泰坦降临英雄定格' },

    // 第三幕：暴雪破墙（31.420 – 48.955s）
    act3Start: { 在: { sec: 31.42 }, basis: '音乐低音抽空进入静谧蓄力：纯白泰坦孤立 8000 粒子低能见度白毛风' },
    bossRoarPanel: { 在: { sec: 34.02 }, basis: '蓄力第 2 小节：三峰 Biomancy 血肉巨山暴风雪中咆哮定格' },
    iceSpearHalo: { 在: { sec: 36.62 }, basis: '蓄力第 3 小节【面板 3C】：纯白泰坦周身环绕 16 根巨型体素冰锥定格' },
    preDropZoom: { 在: { sec: 39.21 }, basis: '蓄力第 4 小节：霜焰双眸极速卡点推近 + 40.88–41.17s 黑屏抽气' },
    drop2Impale: { 在: { sec: 41.17 }, basis: 'BAIXO XEQUE Drop 2 第一核爆鼓【面板 3D】：硬切血肉巨山已扎满 24 根巨型冰锥' },
    acidVsVortex: { 在: { sec: 42.46 }, basis: 'Drop 2 同框对轰 1：荧光绿胃酸洪流与百格体素雪龙卷同框绞杀冻碎' },
    avalancheVsWall: { 在: { sec: 43.76 }, basis: 'Drop 2 同框对轰 2：覆世雪崩巨浪正面撞碎 20 格活体血肉墙 + 军团齐冲' },
    titanVsBeam: { 在: { sec: 45.06 }, basis: 'Drop 2 同框对轰 3：纯白泰坦顶着吞星紫光破风直冲、凝雪巨拳蓄满' },
    fistQuickCut: { 在: { sec: 46.355 }, basis: '1 拍极速特写：纯白压实凝雪巨拳霜雷缠绕' },
    coreQuickCut: { 在: { sec: 47.01 }, basis: '1 拍极速特写：血肉山腹深紫本源核与骨齿笼' },
    fistSlamCore: { 在: { sec: 47.655 }, basis: 'Drop 2 同框对轰 4：凝雪巨拳深砸护核骨齿笼 + 12 道 360° 霜脊钉岳爆发' },

    // 第四幕：永冬封山（48.955 – 65.400s）
    act4Start: { 在: { sec: 48.955 }, basis: '零距反噬同框：雪拳尚未抽离，18 条血肉巨触须瞬间暴起绞缠泰坦' },
    overloadQuickCut: { 在: { sec: 50.25 }, basis: '1 拍极速特写：深紫本源核过载暴走、百条恶脉狂闪' },
    maskCrackCut: { 在: { sec: 50.9 }, basis: '1 拍极速特写：焦橙雕刻南瓜头当场崩裂火光四溅' },
    purpleReversal: { 在: { sec: 51.55 }, basis: '悲壮逆转画格（零裂屏零血条）：紫核星爆震碎泰坦右臂与半肩' },
    brokenStand: { 在: { sec: 52.85 }, basis: '独臂泰坦在漫天白毛风中死死撑立凝望血肉巨山' },
    finalLunge: { 在: { sec: 54.145 }, basis: '决死反扑：独臂泰坦迎着狂舞紫红触手纵身冲入山腹' },
    theEmbrace: { 在: { sec: 55.445 }, basis: '燃尽拥抱：残存左臂死死怀抱暴走紫核，极寒冰霜逆向封冻血肉' },
    skyConverge: { 在: { sec: 57.395 }, basis: '永冬天穹合围：四面八方漫天暴雪巨浪向血肉巨山塌缩' },
    blizzardFreeze: { 在: { sec: 58.69 }, basis: '真空死寂 1 拍（58.69–59.34s）：漫天雪粒完全凝滞，裂纹南瓜冰蓝独眼最后回光' },
    impactBurial1: { 在: { sec: 59.34 }, basis: 'Drop 2 终结小节重鼓：3 帧黑白 RGB 撕裂冲击帧 + 第一波万丈雪浪吞没山腰' },
    impactBurial2: { 在: { sec: 60.64 }, basis: '第二波厚雪峰顶合拢活埋血肉巨山，最后紫红微光熄灭' },
    snowMountainPeace: { 在: { sec: 62.25 }, basis: '低音骤断·尾声：晴空清雾宁静三峰雪山，山顶独留半埋裂纹歪斜南瓜头' },
    filmEnd: { 在: { sec: 65.4 }, basis: '尾音淡尽，全片结束' },
  },
  sound: [
    // 主配乐：BAIXO XEQUE 完整 65.4s（精准保留全部重低音冲击感）
    { asset: '配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE', name: '主配乐', 在: 'act1Start', end: 'filmEnd', loudness: -16.5, fadeOutSec: 0.9 },

    // 第一幕卡点脚步（严格踏在 0.649s 拍点上！）
    { asset: '音效/雪傀儡泰坦/block.snow.step.1', name: '雪步1', 在: { sec: 0.275 }, peakDb: -15 },
    { asset: '音效/雪傀儡泰坦/block.snow.step.2', name: '雪步2', 在: { sec: 1.573 }, peakDb: -15 },
    { asset: '音效/雪傀儡泰坦/block.snow.step.3', name: '雪步3', 在: { sec: 2.875 }, peakDb: -14 },
    { asset: '音效/雪傀儡泰坦/block.snow.step.4', name: '雪步4', 在: { sec: 4.173 }, peakDb: -15 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.step.1', name: '肉步1', 在: { sec: 5.47 }, peakDb: -13 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.step.2', name: '肉步2', 在: { sec: 6.768 }, peakDb: -13 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.step.3', name: '肉步3', 在: { sec: 8.07 }, peakDb: -12 },
    { asset: '音效/雪傀儡泰坦/biomancy.entity.flesh_blob.ambient.1', name: '肉块黏声', 在: { sec: 8.72 }, peakDb: -11 },
    { asset: '音效/雪傀儡泰坦/biomancy.entity.flesh_blob.growl', name: 'Drop1肉怪低吼', 在: 'drop1StandOff', peakDb: -7 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.break.1', name: 'Drop1肉潮压境', 在: 'drop1Horde', peakDb: -9 },

    // 第二幕卡点音效（对齐 Drop 1 第 3–8 小节）
    { asset: '音效/雪傀儡泰坦/entity.wither.spawn', name: '血肉巨山现世', 在: 'act2Start', peakDb: -7 },
    { asset: '音效/雪傀儡泰坦/entity.snowball.throw', name: '小雪球掷出', 在: { after: 'twoHeartsStare', addSec: 0.65 }, peakDb: -11 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.break.1', name: '血肉巨浪压顶', 在: 'fleshWaveClash', peakDb: -6 },
    { asset: '音效/雪傀儡泰坦/entity.generic.explode.1', name: '震飞重摔', 在: { after: 'fleshWaveClash', addSec: 0.12 }, peakDb: -8 },
    { asset: '音效/雪傀儡泰坦/entity.generic.eat.1', name: '吃怡人花与阴郁果', 在: 'eatFruits', peakDb: -9 },
    { asset: '音效/雪傀儡泰坦/entity.player.burp', name: '霜焰双眸骤燃', 在: 'eyesIgnite', peakDb: -11 },
    { asset: '音效/雪傀儡泰坦/item.totem.use', name: '纯白泰坦降临图腾', 在: 'titanReveal', peakDb: -5 },
    { asset: '音效/雪傀儡泰坦/entity.lightning_bolt.thunder.1', name: '泰坦现身雷鸣', 在: { after: 'titanReveal', addSec: 0.04 }, peakDb: -6 },

    // 第三幕：永冬暴风雪呼啸 + 冰锥双镜 + Drop 2 同框对轰极速卡点！
    { asset: '音效/雪傀儡泰坦/weather.rain.1', name: '永冬暴雪呼啸', 在: 'titanReveal', end: 'snowMountainPeace', 循环: true, 速率: 1.35, loudness: -22, fadeOutSec: 1.2 },
    { asset: '音效/雪傀儡泰坦/entity.warden.roar.1', name: '血肉巨山暴雪咆哮', 在: 'bossRoarPanel', peakDb: -6 },
    { asset: '音效/雪傀儡泰坦/block.glass.break.1', name: '16根巨型冰锥凝结', 在: 'iceSpearHalo', peakDb: -8 },
    { asset: '音效/雪傀儡泰坦/entity.warden.sonic_boom.1', name: 'Drop2冰锥贯岳轰击', 在: 'drop2Impale', peakDb: -4 },
    { asset: '音效/雪傀儡泰坦/block.glass.break.2', name: '24根冰锥扎山碎晶', 在: { after: 'drop2Impale', addSec: 0.08 }, peakDb: -5 },
    { asset: '音效/雪傀儡泰坦/entity.wither.shoot', name: '胃酸喷涌对撞雪龙卷', 在: 'acidVsVortex', peakDb: -8 },
    { asset: '音效/雪傀儡泰坦/block.glass.break.3', name: '胃酸凌空冻碎', 在: { after: 'acidVsVortex', addSec: 0.15 }, peakDb: -7 },
    { asset: '音效/雪傀儡泰坦/entity.generic.explode.2', name: '雪崩巨浪撞碎血肉墙', 在: 'avalancheVsWall', peakDb: -5 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.break.2', name: '血肉墙崩飞', 在: { after: 'avalancheVsWall', addSec: 0.08 }, peakDb: -7 },
    { asset: '音效/雪傀儡泰坦/entity.warden.sonic_boom.2', name: '吞星紫光对冲破风', 在: 'titanVsBeam', peakDb: -6 },
    { asset: '音效/雪傀儡泰坦/entity.generic.explode.4', name: '凝雪巨拳砸穿骨齿笼', 在: 'fistSlamCore', peakDb: -4 },
    { asset: '音效/雪傀儡泰坦/block.glass.break.1', name: '360°霜脊钉岳', 在: { after: 'fistSlamCore', addSec: 0.08 }, peakDb: -6 },

    // 第四幕：零距反噬、悲壮拥抱、真空骤停与黑白冲击帧封山
    { asset: '音效/雪傀儡泰坦/entity.warden.roar.2', name: '紫核零距反噬咆哮', 在: 'act4Start', peakDb: -5 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_door.open.1', name: '18条触须绞杀', 在: { after: 'act4Start', addSec: 0.06 }, peakDb: -7 },
    { asset: '音效/雪傀儡泰坦/block.snow.break.3', name: '南瓜面具裂开', 在: 'maskCrackCut', peakDb: -6 },
    { asset: '音效/雪傀儡泰坦/entity.warden.sonic_boom.3', name: '紫核星爆震碎半身', 在: 'purpleReversal', peakDb: -4 },
    { asset: '音效/雪傀儡泰坦/entity.generic.explode.3', name: '泰坦右臂崩碎', 在: { after: 'purpleReversal', addSec: 0.08 }, peakDb: -6 },
    { asset: '音效/雪傀儡泰坦/block.snow.step.2', name: '独臂决死冲锋', 在: 'finalLunge', peakDb: -9 },
    { asset: '音效/雪傀儡泰坦/block.glass.break.2', name: '死抱紫核寒霜蔓延', 在: 'theEmbrace', peakDb: -7 },
    { asset: '音效/雪傀儡泰坦/entity.lightning_bolt.thunder.2', name: '黑白冲击帧·永冬埋葬天崩', 在: 'impactBurial1', end: 'filmEnd', peakDb: -3, fadeOutSec: 2.4 },
    { asset: '音效/雪傀儡泰坦/entity.warden.sonic_boom.4', name: '终极封山冲击波', 在: { after: 'impactBurial1', addSec: 0.04 }, peakDb: -4 },
    { asset: '音效/雪傀儡泰坦/block.snow.break.4', name: '万丈雪山合拢封死', 在: 'impactBurial2', peakDb: -7 },
  ],
  // 音量走势：58.69–59.34s 暴雪骤停 1 拍抽真空死寂，59.34s 3 帧黑白冲击帧瞬间满格炸裂！
  gainAutomation: [
    {
      target: { names: ['主配乐', '永冬暴雪呼啸'] },
      points: [
        { 在: { sec: 58.62 }, db: 0 },
        { 在: { sec: 58.69 }, db: -30, curve: 'cosine' },
        { 在: { sec: 59.3 }, db: -30 },
        { 在: { sec: 59.34 }, db: 1.5, curve: 'cosine' },
        { 在: { sec: 62.25 }, db: 0 },
        { 在: { sec: 65.4 }, db: -14, curve: 'equalPowerOut' },
      ],
    },
  ],
});
