// 7-回城报告（第五轮 B6 重写，用户 12-04 拍板方案二）：
// 5 镜完整对齐 1/60s（总长 17.350s = 1041 帧）：
//   镜 1 炸出竖井（0.000～2.400s）：修好旧版段头静（井底闷炮余波 + 双人破风窜出 + 卫兵惊退甲响 + 重落滑刹）
//   镜 2 惊魂定调（2.400～10.950s）：7-黄叛-活不成（2.450s, 2.949s）+ 7-刘心忠-速报城主（5.450s, 5.143s，字幕 +0.4s 延尾收于 10.900s < 10.950s 切点）
//   镜 3 机械城防室·疾书（10.950～12.350s）：进室短促齿轮咬合（不加底噪/混响）+ 柔和疾书声
//   镜 4 书页特写（12.350～15.350s）：调柔写字声（降速降增益去刺耳高频），1.45s 干净留白供通读
//   镜 5 合书急递（15.350～17.350s）：修好旧版递书没声（掀页、拍合、跨步、接书入怀甲响、推开木门、疾出破风）
import { defineSeg } from '@engine/段/段定义.ts';

export default defineSeg({
  scene: '7-收场',
  sec: 17.35,
  width: 1280,
  height: 720,
  terrain: ['主世界-116'],
  sound: [
    // ── 镜 1：炸出竖井（0.000～2.400s） ──
    { sec: 0.0, asset: '音效/entity.firework_rocket.large_blast_far', name: '井底炮响余波', 档: '中 -20', 长秒: 0.95, 速率: 0.85, 增益: 0.58, fadeOutSec: 0.35 },
    { sec: 0.12, asset: '音效/efn.whoosh_heavy_1', name: '刘心忠破风窜出', 档: '中 -20', 长秒: 0.72, 速率: 1.06, 增益: 0.62, fadeOutSec: 0.18 },
    { sec: 0.24, asset: '音效/efn.whoosh_heavy_2', name: '黄叛破风窜出', 档: '中 -20', 长秒: 0.72, 速率: 1.1, 增益: 0.56, fadeOutSec: 0.18 },
    { sec: 0.52, asset: '音效/item.armor.equip_iron.2', name: '卫兵惊退甲响', 档: '脚步 -30', 长秒: 0.43, 增益: 0.45 },
    { sec: 0.68, asset: '音效/block.stone.step.5', name: '卫兵惊退步', 档: '脚步 -30', 长秒: 0.48, 增益: 0.24 },
    // 重落、滑刹对着画面落地：坑口.ts 的 pitFxEvents() 里 liuLandSec 1.127、huangLandSec 1.187（落地碎屑也用它）。
    //   原来写死在 1.56～1.64 秒，比画面落地晚 0.43 秒，声音响时两人已经滑完在起身（看片 12-06 复看）
    { sec: 1.13, asset: '音效/entity.generic.big_fall', name: '刘心忠重落', 档: '中 -20', 长秒: 0.25, 增益: 0.42 },
    { sec: 1.15, asset: '音效/block.stone.fall.2', name: '刘心忠滑刹', 档: '脚步 -30', 长秒: 0.48, 速率: 0.92, 增益: 0.32, fadeOutSec: 0.12 },
    { sec: 1.19, asset: '音效/entity.generic.small_fall', name: '黄叛重落', 档: '中 -20', 长秒: 0.25, 增益: 0.38 },
    { sec: 1.21, asset: '音效/block.stone.fall.5', name: '黄叛滑刹', 档: '脚步 -30', 长秒: 0.52, 速率: 0.95, 增益: 0.28, fadeOutSec: 0.12 },
    { sec: 2.02, asset: '音效/block.stone.step.2', name: '卫兵围拢步', 档: '脚步 -30', 长秒: 0.42, 增益: 0.22 },

    // ── 镜 2：惊魂定调（2.400～10.950s，按定稿实配对齐，字幕在切进镜 3 前自然收完） ──
    { sec: 2.45, lines: '7-黄叛-活不成' },
    { sec: 5.45, lines: '7-刘心忠-速报城主' },
    { sec: 7.85, asset: '音效/item.armor.equip_generic.3', name: '刘心忠转身发令', 档: '脚步 -30', 长秒: 0.19, 增益: 0.35 },
    { sec: 9.55, asset: '音效/block.stone.step.5', name: '迈向指挥室1', 档: '脚步 -30', 长秒: 0.45, 增益: 0.22 },
    { sec: 10.18, asset: '音效/block.stone.step.2', name: '迈向指挥室2', 档: '脚步 -30', 长秒: 0.45, 增益: 0.22 },

    // ── 镜 3：机械城防室·疾书（10.950～12.350s） ──
    { sec: 10.95, asset: '音效/create.cogs', name: '指挥室齿轮运转', 档: '脚步 -30', 长秒: 1.35, 速率: 0.95, 增益: 0.24, fadeOutSec: 0.35 },
    { sec: 11.15, asset: '音效/entity.villager.work_cartographer.1', name: '室内疾书1', 档: '脚步 -30', 长秒: 0.56, 速率: 0.86, 增益: 0.82, fadeOutSec: 0.12 },
    { sec: 11.78, asset: '音效/entity.villager.work_cartographer.2', name: '室内疾书2', 档: '脚步 -30', 长秒: 0.52, 速率: 0.84, 增益: 0.78, fadeOutSec: 0.12 },

    // ── 镜 4：书页特写·推测落笔（12.350～15.350s，柔和写字去高频刺耳） ──
    { sec: 12.38, asset: '音效/entity.villager.work_cartographer.3', name: '落笔·未见尸首', 档: '中 -20', 长秒: 0.48, 速率: 0.88, 增益: 0.95, fadeOutSec: 0.12 },
    { sec: 12.82, asset: '音效/entity.villager.work_cartographer.1', name: '落笔·多半已死', 档: '中 -20', 长秒: 0.42, 速率: 0.85, 增益: 1.05, fadeOutSec: 0.12 },
    { sec: 13.52, asset: '音效/entity.villager.work_cartographer.2', name: '落款署名', 档: '中 -20', 长秒: 0.42, 速率: 0.84, 增益: 0.92, fadeOutSec: 0.14 },

    // ── 镜 5：合书封缄·快使急递（15.350～17.350s） ──
    { sec: 15.42, asset: '音效/item.book.page_turn.3', name: '掀页合书', 档: '中 -20', 长秒: 0.45, 增益: 2.2, fadeOutSec: 0.08 },
    { sec: 15.72, asset: '音效/item.book.put.1', name: '拍合成书', 档: '中 -20', 长秒: 0.3, 增益: 1.65 },
    { sec: 15.62, asset: '音效/block.wood.step.1', name: '快使跨步上前', 档: '脚步 -30', 长秒: 0.45, 增益: 0.24 },
    { sec: 16.25, asset: '音效/item.book.put.2', name: '接书入怀', 档: '中 -20', 长秒: 0.34, 速率: 1.05, 增益: 1.45 },
    { sec: 16.28, asset: '音效/item.armor.equip_iron.4', name: '快使收胸甲响', 档: '脚步 -30', 长秒: 0.42, 增益: 0.48 },
    { sec: 16.58, asset: '音效/block.wood.step.5', name: '快使转身发力', 档: '脚步 -30', 长秒: 0.46, 增益: 0.26 },
    { sec: 16.75, asset: '音效/block.chest.open', name: '推开指挥室木门', 档: '中 -20', 长秒: 0.42, 速率: 1.15, 增益: 0.42, fadeOutSec: 0.1 },
    { sec: 16.92, asset: '音效/block.wood.step.3', name: '快使疾出步', 档: '脚步 -30', 长秒: 0.4, 增益: 0.25, fadeOutSec: 0.08 },
    { sec: 16.95, asset: '音效/efn.whoosh_light_1', name: '快使披风破风', 档: '脚步 -30', 长秒: 0.38, 速率: 1.12, 增益: 0.42, fadeOutSec: 0.1 },
  ],
});
