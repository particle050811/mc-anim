// 1-永冬封岳 场时间线（全片 65.40 秒，严丝合缝卡点 BAIXO XEQUE 音乐节拍结构）：
// - 0.00–10.00s 前奏 1：小雪傀儡横拍走过纯净雪原 → 恶性脉络 → 血肉荒原与 Biomancy 原生血肉生物
// - 10.00s Drop 1：切至居中背影白光直面血肉生物群（BV1TkhX6VEvz 标志构图）
// - 16.00–31.50s 第二幕：吞星血肉巨山现世 → 2 颗红心掷雪球被震飞坠入肉缝 → 发现并吃下怡人花+阴郁果
// - 31.50–41.00s 蓄力 2：红心暴涨满屏、雪傀儡泰坦降临锁定永冬暴风雪 + 踏雪净土 → 血肉巨山拔起真身 → 强化雪傀儡军团 + 巨型雪球连珠炮
// - 41.00s Drop 2 核爆点：20 格血肉墙倾轧 vs 覆世雪崩巨浪正面撞碎
// - 48.00–65.40s 第四幕：百格体素雪龙卷冻碎胃酸 → 凝雪巨拳·霜脊钉岳砸碎护胸肋骨 → 不敌紫核过载反扑轰碎半身退回残血半颗红心 → 59.9–60.3s 暴雪骤停抽真空 → 60.3s 黑白冲击帧+永冬埋葬盖成皑皑雪山！
import { defineSceneTimeline } from '@engine/段/窗口段.ts';

export default defineSceneTimeline({
  scene: '1-永冬封岳',
  events: {
    // 第一幕：污染漫行（0.00 – 16.00s）
    act1Start: { 在: { sec: 0 }, basis: '纯净雪原开场，小雪傀儡侧拍摇摆前行' },
    lightCorrupt: { 在: { sec: 3.4 }, basis: '雪地上爬出细碎暗红恶性脉络' },
    heavyCorrupt: { 在: { sec: 6.8 }, basis: '全面沦为血肉荒原，遭遇 Biomancy 血肉牛/猪/羊/鸡与原生肉块' },
    drop1StandOff: { 在: { sec: 10.0 }, basis: 'BAIXO XEQUE Drop 1：切孤勇居中背影泛纯白圣光直面血肉生物围堵' },

    // 第二幕：绝境吞果（16.00 – 31.50s）
    act2Start: { 在: { sec: 16.0 }, basis: '镜头拔高拉远，72 格暗红血肉巨山 / 血肉墙现世' },
    twoHeartsStare: { 在: { sec: 19.2 }, basis: '致敬 2 颗红心小雪傀儡仰视百格巨山，倔强掷出一颗小雪球' },
    snowballThrow: { 在: { sec: 20.8 }, basis: '小小雪球砸在百格肉墙上碎成微尘' },
    knockedIntoPit: { 在: { sec: 22.0 }, basis: '血肉巨浪冲击将小雪傀儡震飞坠入山脚断崖肉缝' },
    findPlants: { 在: { sec: 25.0 }, basis: '残血半颗红心闪烁，在血肉环抱的最后一块白雪上发现怡人花与阴郁果' },
    eatPleasant: { 在: { sec: 26.8 }, basis: '吃下怡人花：翡翠金光回血' },
    eatMalgrum: { 在: { sec: 28.6 }, basis: '吃下阴郁果：暗紫金流光爆发，红心开始倍增' },

    // 第三幕：暴雪破墙（31.50 – 48.00s）
    act3Start: { 在: { sec: 31.5 }, basis: '音乐回落蓄力：红心黄心暴涨铺满屏顶，冰蓝霜焰点燃南瓜眼缝' },
    titanAwaken: { 在: { sec: 33.2 }, basis: '30 格雪傀儡泰坦破坑降世，强制锁定永冬暴风雪天气 + 踏雪净土' },
    bossStandUp: { 在: { sec: 35.6 }, basis: '整座血肉巨山撕裂拔起化作 52 格原始血肉泰坦真身，喷吐肉块潮' },
    legionAndBarrage: { 在: { sec: 37.8 }, basis: '暴雪塑强化雪傀儡军团迎击 + 巨型雪球连珠炮轰炸肉山' },
    drop2WallClash: { 在: { sec: 41.0 }, basis: 'BAIXO XEQUE 最强 Drop 2：20 格血肉墙倾轧 vs 覆世雪崩巨浪迎面撞碎' },
    wallShatter: { 在: { sec: 43.2 }, basis: '白雪巨浪彻底轰垮半面血肉墙，漫天雪肉崩飞' },

    // 第四幕：永冬封山（48.00 – 65.40s）
    act4Start: { 在: { sec: 48.0 }, basis: '原始血肉泰坦喷吐高压荧光绿胃酸洪流，雪傀儡泰坦扯落百格体素雪龙卷冻碎酸柱' },
    beamAndFist: { 在: { sec: 52.4 }, basis: 'Boss 发动吞星超载紫光吐息，雪傀儡泰坦强闯射线蓄起凝雪巨拳' },
    fistSlamRibs: { 在: { sec: 54.4 }, basis: '凝雪巨拳·霜脊钉岳凌空砸碎护胸肋骨笼，紫核暴露' },
    bossCounter: { 在: { sec: 56.6 }, basis: '悲壮逆转：紫核过载再生暴走反扑，轰碎雪傀儡泰坦半边身躯，满屏红心碎裂退回残血半颗心' },
    blizzardFreeze: { 在: { sec: 59.9 }, basis: '濒死抱核燃尽极限：漫天暴风雪骤停 0.4 秒，音效抽真空死寂蓄力' },
    impactBurial: { 在: { sec: 60.3 }, basis: '3 帧黑白剪影 RGB 撕裂 Impact Frame + 永冬埋葬：整片暴雪云穹坍塌活埋血肉巨山' },
    snowMountainPeace: { 在: { sec: 62.4 }, basis: '狂风渐歇化作鹅毛大雪，巨型雪堆覆盖血肉化作皑皑雪山，山顶独留半埋裂纹南瓜头' },
    filmEnd: { 在: { sec: 65.4 }, basis: '尾音淡尽，全片结束' },
  },
  sound: [
    // 主配乐：BAIXO XEQUE 完整 65.4s（压成 -17 LUFS 托底，让重打击与暴风雪透出来）
    { asset: '配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE', name: '主配乐', 在: 'act1Start', end: 'filmEnd', loudness: -17, fadeOutSec: 0.9 },

    // 第一幕脚步声（前半踩雪，后半踩进黏腻血肉地）
    { asset: '音效/雪傀儡泰坦/block.snow.step.1', name: '雪步1', 在: { sec: 0.7 }, peakDb: -16 },
    { asset: '音效/雪傀儡泰坦/block.snow.step.2', name: '雪步2', 在: { sec: 1.6 }, peakDb: -16 },
    { asset: '音效/雪傀儡泰坦/block.snow.step.3', name: '雪步3', 在: { sec: 2.5 }, peakDb: -16 },
    { asset: '音效/雪傀儡泰坦/block.snow.step.4', name: '雪步4', 在: { sec: 4.1 }, peakDb: -16 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.step.1', name: '肉步1', 在: { sec: 5.5 }, peakDb: -14 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.step.2', name: '肉步2', 在: { sec: 6.9 }, peakDb: -13 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.step.3', name: '肉步3', 在: { sec: 8.2 }, peakDb: -13 },
    { asset: '音效/雪傀儡泰坦/biomancy.entity.flesh_blob.ambient.1', name: '肉块黏声', 在: { sec: 7.4 }, peakDb: -12 },
    { asset: '音效/雪傀儡泰坦/biomancy.entity.flesh_blob.growl', name: '肉怪低吼', 在: 'drop1StandOff', peakDb: -8 },

    // 第二幕：巨山现世、雪球、震飞、吃怡人花与阴郁果
    { asset: '音效/雪傀儡泰坦/entity.wither.spawn', name: '血肉巨山现世', 在: 'act2Start', peakDb: -8 },
    { asset: '音效/雪傀儡泰坦/entity.snowball.throw', name: '小雪球掷出', 在: 'snowballThrow', peakDb: -12 },
    { asset: '音效/雪傀儡泰坦/block.snow.break.1', name: '雪球微碎', 在: { after: 'snowballThrow', addSec: 0.45 }, peakDb: -14 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.break.1', name: '血肉击飞', 在: 'knockedIntoPit', peakDb: -7 },
    { asset: '音效/雪傀儡泰坦/entity.generic.explode.1', name: '断崖重摔', 在: { after: 'knockedIntoPit', addSec: 0.25 }, peakDb: -9 },
    { asset: '音效/雪傀儡泰坦/entity.generic.eat.1', name: '吃怡人花', 在: 'eatPleasant', peakDb: -10 },
    { asset: '音效/雪傀儡泰坦/entity.generic.eat.2', name: '吃阴郁果', 在: 'eatMalgrum', peakDb: -10 },
    { asset: '音效/雪傀儡泰坦/entity.player.burp', name: '吞果完成', 在: { after: 'eatMalgrum', addSec: 0.7 }, peakDb: -12 },

    // 第三幕：泰坦觉醒 + 永冬暴风雪狂啸循环垫底 + 血肉巨山拔起 + 雪球炮 + 雪崩撞血肉墙
    { asset: '音效/雪傀儡泰坦/item.totem.use', name: '泰坦觉醒图腾音', 在: 'titanAwaken', peakDb: -6 },
    { asset: '音效/雪傀儡泰坦/entity.lightning_bolt.thunder.1', name: '锁天暴雪雷鸣', 在: { after: 'titanAwaken', addSec: 0.1 }, peakDb: -7 },
    // 暴风雪风声：用原版大雨音调高微速（rate 1.35）模拟呼啸狂雪，从泰坦降世延续到封山渐歇！
    { asset: '音效/雪傀儡泰坦/weather.rain.1', name: '永冬暴雪呼啸', 在: 'titanAwaken', end: 'filmEnd', 循环: true, 速率: 1.35, loudness: -22, fadeOutSec: 2.5 },
    { asset: '音效/雪傀儡泰坦/entity.warden.roar.1', name: '血肉泰坦拔起怒吼', 在: 'bossStandUp', peakDb: -6 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_block.break.2', name: '肉山裂开', 在: { after: 'bossStandUp', addSec: 0.2 }, peakDb: -8 },
    { asset: '音效/雪傀儡泰坦/entity.snowball.throw', name: '雪球炮齐射1', 在: 'legionAndBarrage', peakDb: -10 },
    { asset: '音效/雪傀儡泰坦/entity.generic.explode.2', name: '雪球连爆1', 在: { after: 'legionAndBarrage', addSec: 0.7 }, peakDb: -8 },
    { asset: '音效/雪傀儡泰坦/block.glass.break.1', name: '碎冰炸裂1', 在: { after: 'legionAndBarrage', addSec: 1.3 }, peakDb: -9 },
    { asset: '音效/雪傀儡泰坦/entity.generic.explode.3', name: '雪球连爆2', 在: { after: 'legionAndBarrage', addSec: 1.9 }, peakDb: -8 },
    { asset: '音效/雪傀儡泰坦/biomancy.flesh_door.open.1', name: '血肉墙推起', 在: 'drop2WallClash', peakDb: -7 },
    { asset: '音效/雪傀儡泰坦/entity.warden.sonic_boom.1', name: '雪崩巨浪撞墙', 在: 'wallShatter', peakDb: -5 },
    { asset: '音效/雪傀儡泰坦/block.glass.break.2', name: '冰墙碎肉崩飞', 在: { after: 'wallShatter', addSec: 0.12 }, peakDb: -6 },

    // 第四幕：百格雪龙卷、吞星射线、凝雪巨拳砸骨、过载反扑、暴雪骤停、黑白冲击帧永冬埋葬
    { asset: '音效/雪傀儡泰坦/entity.wither.shoot', name: '胃酸喷涌', 在: 'act4Start', peakDb: -9 },
    { asset: '音效/雪傀儡泰坦/block.glass.break.3', name: '酸液冻碎', 在: { after: 'act4Start', addSec: 1.4 }, peakDb: -8 },
    { asset: '音效/雪傀儡泰坦/entity.warden.sonic_boom.2', name: '吞星紫光射线', 在: 'beamAndFist', peakDb: -6 },
    { asset: '音效/雪傀儡泰坦/entity.generic.explode.4', name: '凝雪巨拳砸骨', 在: 'fistSlamRibs', peakDb: -4 },
    { asset: '音效/雪傀儡泰坦/block.glass.break.1', name: '肋骨笼碎裂', 在: { after: 'fistSlamRibs', addSec: 0.08 }, peakDb: -6 },
    { asset: '音效/雪傀儡泰坦/entity.warden.roar.2', name: '紫核过载暴走', 在: 'bossCounter', peakDb: -5 },
    { asset: '音效/雪傀儡泰坦/entity.warden.sonic_boom.3', name: '反扑轰碎半身', 在: { after: 'bossCounter', addSec: 0.4 }, peakDb: -4 },
    { asset: '音效/雪傀儡泰坦/block.snow.break.3', name: '雪躯崩裂', 在: { after: 'bossCounter', addSec: 0.5 }, peakDb: -7 },
    { asset: '音效/雪傀儡泰坦/entity.lightning_bolt.thunder.2', name: '永冬埋葬天崩', 在: 'impactBurial', end: 'filmEnd', peakDb: -3, fadeOutSec: 2.2 },
    { asset: '音效/雪傀儡泰坦/entity.warden.sonic_boom.4', name: '黑白冲击波', 在: { after: 'impactBurial', addSec: 0.04 }, peakDb: -4 },
    { asset: '音效/雪傀儡泰坦/block.snow.break.4', name: '巨雪堆积封山', 在: { after: 'impactBurial', addSec: 0.9 }, peakDb: -8 },
  ],
  // 音量走势：59.9s–60.3s 暴雪骤停 0.4 秒抽真空死寂，60.3s 黑白冲击帧瞬间满格轰炸！
  gainAutomation: [
    {
      target: { names: ['主配乐', '永冬暴雪呼啸'] },
      points: [
        { 在: { sec: 59.82 }, db: 0 },
        { 在: { sec: 59.9 }, db: -28, curve: 'cosine' },
        { 在: { sec: 60.26 }, db: -28 },
        { 在: { sec: 60.3 }, db: 1.5, curve: 'cosine' },
        { 在: { sec: 62.4 }, db: 0 },
        { 在: { sec: 65.4 }, db: -14, curve: 'equalPowerOut' },
      ],
    },
  ],
});
