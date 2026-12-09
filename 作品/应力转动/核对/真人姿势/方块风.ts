// 核对-真人姿势 的「方块风」：拿真人动捕换算的数对着全片现在的姿势改过、留着方块人味道的版本（规则见 .agents/memory/画面/方块人姿势.md），给 视图.ts 按名字引。
// 每个都从全片那一格（现状.ts 同名）出发，只改 note 里说的几个关节，改成多少参照哪条真人数据（只引许可能进仓库的 CMU、Bandai Namco）。
// 只是提议：全片用不用、怎么接进招式，由改姿势那一路定。
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import type { Posed } from './类型.ts';

/** 没写的关节：站直、两手自然下垂（同 借刀/动作/关键帧.ts 的 restJoints） */
const REST: Omit<FigurePose, 'loc'> = {
  pitch: 0, squash: 1, headPitch: 0, headYaw: 0, legR: 0, legL: 0, armR: 8, armRRoll: 4, armL: -10, armLRoll: 6,
  kneeR: 0, kneeL: 0, elbowR: 10, elbowL: 35, ground: 1, yaw: 0, twist: 0, legRRoll: 0, legLRoll: 0, legRYaw: 0, legLYaw: 0, armRYaw: 0, armLYaw: 0,
};
const at0 = (j: Partial<FigurePose>): FigurePose => ({ ...REST, ...j, loc: [0, 0, 0] });

export const blockyPoses: Record<string, { note: string; get: () => Posed }> = {
  // ---- 空中旋斩、团身 ----
  '封面278': {
    note: '上身、刀照旧；两腿照真人旋踢的分工拆开：远的右腿收（101/膝 129 → 70/80），近的左腿往外伸（90/膝 132 → 35/25、往外张 35，封面机位里伸到画面右边，不冲着镜头），身子后仰 12（CMU 90_05 旋踢 540 腾空：收的那条 66/膝 65、伸的那条 56/膝 32，身子后仰 13～32）',
    get: () => ({
      pose: at0({ pitch: 12, twist: -30, headPitch: -8, headYaw: 24, legR: 70, kneeR: 80, legRRoll: -8, legL: 35, kneeL: 25, legLRoll: -35, armR: 90, armRRoll: -22, armRYaw: -55, elbowR: 12, armL: 35, armLRoll: 50, elbowL: 40, ground: 0 }),
      blade: { angle: 270, side: 65 },
    }),
  },
  '旋斩蓄215': {
    note: '上身照旧；两腿一收一伸：右腿收（75/膝 95），左腿从收着（40/膝 90）改成往外伸（30/30、往外张 30）（同上 CMU 90_05；85_01 旋子转体：一腿屈 83～104、一腿近直 20～41）',
    get: () => ({
      pose: at0({ pitch: -6, twist: -45, headPitch: 6, headYaw: -6, legR: 75, kneeR: 95, legRRoll: -6, legL: 30, kneeL: 30, legLRoll: -30, armR: 26, armRRoll: 44, armRYaw: 1, elbowR: 70, armL: 50, armLRoll: -60, elbowL: 30, ground: 0 }),
    }),
  },
  '团身': {
    note: '膝 140～145 → 100～108、大腿 104～110 → 95～105，两膝分开（roll −12）看得出两条腿，手抓小腿；真人后空翻团最紧那帧大腿贴胸 137～141、膝 125～134（CMU 88_01 第 68 帧），方块人折到这么深腿就缩成一坨',
    get: () => ({
      pose: at0({ pitch: -10, headPitch: -25, legR: 105, kneeR: 100, legRRoll: -12, legL: 95, kneeL: 108, legLRoll: -12, armR: 30, armRRoll: -10, elbowR: 80, armL: 30, armLRoll: -10, elbowL: 80, ground: 0 }),
    }),
  },
  // ---- 居合、横斩 ----
  '居合预备': {
    note: '前倾 −22 → −8（真人持刀躯干直：Bandai Namco slash 从架势到劈完前倾 −9～+4），低重心改靠腿：前腿 48/膝 72 → 55/65，后腿 −30/膝 42 → −40/18 拉长；头不用再抬那么多（18 → 6）',
    get: () => ({
      pose: at0({ pitch: -8, twist: 28, headPitch: 6, headYaw: -26, legR: 55, kneeR: 65, legRRoll: -6, legL: -40, kneeL: 18, legLRoll: -12, armR: 22, armRRoll: 48, armRYaw: -58, elbowR: 72, armL: 8, armLRoll: 22, elbowL: 58 }),
    }),
  },
  '居合出手': {
    note: '前倾 −18 → −6，扭 −42 → −50 跟着刀送出去，后腿蹬直（−38/膝 22 → −45/12）成弓步；手、刀照旧',
    get: () => ({
      pose: at0({ pitch: -6, twist: -50, headPitch: 4, headYaw: 38, legR: 60, kneeR: 62, legRRoll: -6, legL: -45, kneeL: 12, legLRoll: -12, armR: 88, armRRoll: -6, armRYaw: -58, elbowR: 4, armL: -30, armLRoll: -30, elbowL: 30 }),
      blade: { angle: 270, side: 105 },
    }),
  },
  '横斩出手': {
    note: '两腿从站直（0/0）改成上步弓步（右 45/膝 50、左 −35/15；Bandai Namco slash 劈完前腿膝 63～70），前倾 −18 → −6，扭 48 → 55',
    get: () => ({
      pose: at0({ pitch: -6, twist: 55, headYaw: -36, legR: 45, kneeR: 50, legRRoll: -8, legL: -35, kneeL: 15, legLRoll: -10, armR: 88, armRYaw: 78, elbowR: 4, armL: -26, armLRoll: -24, armLYaw: 10, elbowL: 30 }),
      blade: { angle: 270, side: -104 },
    }),
  },
  // ---- 起跳、腾空、落地 ----
  '起跳蹲': {
    note: '两腿一齐蹲（现状右膝 110、大腿只 22，右脚悬在身后），前倾 −12 → −32，两臂甩到身后；真人立定跳蹲到底：前倾 −27～−53、大腿 71～88、膝 62～85（CMU 16_01、16_07）',
    get: () => ({
      pose: at0({ pitch: -32, headPitch: 24, legR: 70, kneeR: 88, legRRoll: -6, legL: 66, kneeL: 84, legLRoll: -6, armR: -55, armRRoll: -8, elbowR: 20, armL: -55, armLRoll: -8, elbowL: 20 }),
    }),
  },
  '腾空': {
    note: '从「腾空舒展」改：两腿一收一伸（50/膝 65、15/30；CMU 82_04 跳下空中 41/53、18/21），两臂往上往外张成 V（臂抬过水平后 roll 正才是往外，现状 −55 其实是往里收）',
    get: () => ({
      pose: at0({ pitch: -10, headPitch: 12, legR: 50, kneeR: 65, legRRoll: -5, legL: 15, kneeL: 30, legLRoll: -5, armR: 120, armRRoll: 35, elbowR: 25, armL: 100, armLRoll: 30, elbowL: 30, ground: 0 }),
    }),
  },
  '落地缓冲': {
    note: '膝 112～115 → 95～105（方块腿折过 110 就成一坨），少蹲的那点靠多前倾补（−38 → −42），一脚前一脚后；真人大落差落地膝到 118～130、前倾 −52（CMU 82_04），一般落地膝 70～76（16_07）',
    get: () => ({
      pose: at0({ pitch: -42, headPitch: 34, legR: 95, kneeR: 105, legRRoll: -8, legL: 70, kneeL: 95, legLRoll: -8, armR: 55, armRRoll: -20, elbowR: 35, armL: 45, armLRoll: -25, elbowL: 40 }),
    }),
  },
  // ---- 冲刺 ----
  '起跑': {
    note: '从「起跑压」改：蹬地的后腿伸直（49/膝 81 → −35/8；CMU 143_03 起跑第一步蹬地腿膝 0），前腿膝 94 → 95、大腿 111 → 75，两臂一前一后',
    get: () => ({
      pose: at0({ pitch: -38, twist: -10, headPitch: 34, legR: 75, kneeR: 95, legL: -35, kneeL: 8, armR: -65, armRRoll: -6, elbowR: 40, armL: 70, elbowL: 90 }),
    }),
  },
  '疾跑·蹬地': {
    note: '前倾 −33 → −24（真人全速 −4～−19，CMU 143_01；动漫快跑多压一点），摆动腿膝 ≤ 100（现状到 136），蹬地腿往后伸直（−28/膝 12），肘 85～90 一前一后',
    get: () => ({
      pose: at0({ pitch: -24, twist: -8, headPitch: 20, legR: -28, kneeR: 12, legL: 70, kneeL: 100, armR: 50, armRRoll: -5, elbowR: 90, armL: -60, armLRoll: -5, elbowL: 85, ground: 1 }),
    }),
  },
  '疾跑·腾空': {
    note: '同上；腾空两腿劈开：前腿 75/膝 100、后腿 −30/膝 50 正往前收（真人全速腾空：前 46～53/膝 33～82、后 −1～−20/膝 15～38）',
    get: () => ({
      pose: at0({ pitch: -24, twist: 8, headPitch: 20, legR: 75, kneeR: 100, legL: -30, kneeL: 50, armR: -60, armRRoll: -5, elbowR: 85, armL: 50, armLRoll: -5, elbowL: 90, ground: 0 }),
    }),
  },
  '疾跑·落地': {
    note: '同上；落地腿落在身子下方偏前（25/膝 35），后腿脚跟往屁股收（−15/膝 100），两臂摆到中间',
    get: () => ({
      pose: at0({ pitch: -22, headPitch: 20, legR: 25, kneeR: 35, legL: -15, kneeL: 100, armR: -20, armRRoll: -5, elbowR: 80, armL: 25, armLRoll: -5, elbowL: 80, ground: 1 }),
    }),
  },
  // ---- 拉弓（黄叛左手弓） ----
  '拉满': {
    note: '手照旧：现状是原版式的两臂往前、拉弦手拉到胸前（弓臂伸直平举、拉弦肘 150），比 CMU 79_86 那条比划的（弓臂弯 39、只抬到 58）还像样。真人侧身拉到下巴（79_86 胸比髋往外拧 22），方块人肩宽臂短（两肩相距 12 像素、肩到手 9 像素），侧过去拉弦手够不着下巴，试过不成。只把站姿打开（两腿 roll −16）、胸再侧一点（扭 −30 → −38）、头更转向靶',
    get: () => ({
      pose: at0({ pitch: 0, twist: -38, headPitch: 0, headYaw: 36, legR: 4, kneeR: 6, legRRoll: -16, legL: -4, kneeL: 6, legLRoll: -16, armR: 94, armRRoll: -90, armRYaw: 38, elbowR: 150, armL: 96, armLYaw: 30, elbowL: 4 }),
      bow: { pull: 1, nocked: true },
    }),
  },
  // ---- 挨打、被击飞 ----
  '重击后仰': {
    note: '头往后甩 36 → 往前收 −18（身子被打得往后倒时头跟不上、下巴往胸口收：CMU 90_18 往后摔头 −31～−36；挨正脸那一下才往后甩），一只脚往后退一步撑（−28/膝 22），两手往前往外甩',
    get: () => ({
      pose: at0({ pitch: 28, headPitch: -18, legR: 38, kneeR: 50, legL: -28, kneeL: 22, legLRoll: -6, armR: 75, armRRoll: -25, elbowR: 35, armL: 85, armLRoll: -30, elbowL: 30 }),
    }),
  },
  '打飞': {
    note: '从「打飞出手」改：身子仰得更平（30 → 50），两腿一前一后甩起来（75/膝 25、40/55），一只手往后伸着要撑地、一只手往前乱抓，头收 −32（CMU 90_18 往后摔：前倾 +52～+69、腿 33～49 近直、手往后 −24～−44、头 −34～−57）',
    get: () => ({
      pose: at0({ pitch: 50, headPitch: -32, legR: 75, kneeR: 25, legL: 40, kneeL: 55, legLRoll: -8, armR: -35, armRRoll: -25, elbowR: 40, armL: 60, armLRoll: -45, elbowL: 30, ground: 0 }),
    }),
  },
};
