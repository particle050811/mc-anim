// 核对-爆炸环境 的视图表（纯数据，段.ts 也读）：古城借刀场子里（篇/古城寻卷/借刀/地点.ts 的 arena，地面脚底 y −51 = 场景 z −1）一个例子一个镜头，接着排（sequenceViews）。
// 每个例子的东西（爆炸、崩碎、烟尘、光）按这个视图自己的钟（τ，视图里第几秒）算，key 是它的关键时刻（炸、出手、落地、撞上）；左上角写「key ±几帧」。
// dark：这一镜按黑暗效果最暗那一下调灯（夜视灯压到四成、雾收到 48 格），和同机位不压的那一镜对比。机位是场景坐标（G4 换算，Z 朝上），lens 是 36mm 画幅焦距。
// 地点：爆炸在场子东半边平地；音爆、重落地、疾跑、砸地在场子北边那条空地（游戏 z 215～220，平的，地上只有幽匿脉和几个感测体），音爆往西 30 格同 核对/打击感；
// 撞墙撞的是大道中墙（游戏 z 210、厚 1 格，两边是有顶的廊道，廊道地面脚底 y −49）。机位都按方块格查过视线（中间没有实心方块挡着）。
import type { Cam } from '@engine/core/机位.ts';
import { sequenceViews } from '@engine/段/核对段.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';

export type ExampleKind = 'explosion' | 'sonicBoom' | 'landing' | 'footsteps' | 'wallImpact' | 'groundSmash' | 'wallCracks';
export type View = { name: string; note: string; kind: ExampleKind; length: number; key: number; keyLabel?: string; cam: Cam; dark?: boolean };

/** 场子地面（场景 z） */
export const floorZ = -1;
/** 迫击炮炸点：场子东半边平地上离地 0.4 格 */
export const blastAt = G4(-856.5, -50.6, 223.5);
/** 音爆：监守者脚底、打到的点（往西 30 格、胸口高），蓄力开始在视图里第几秒 */
export const wardenFeet = G4(-846.5, -51, 217.5);
export const boomTarget = G4(-876.5, -49.6, 217.5);
export const boomCharge = 0.3;
/** 重落地：李樱从 8 格高落下来的落点（北边空地西段） */
export const landAt = G4(-893.5, -51, 217.5);
/** 疾跑：沿北边空地 z 219.5 那排往西跑，25 米/秒（x −885 以西是深板岩地面，浅坑、裂纹看得清；以东是幽匿块，黑裂纹看不出） */
export const runFrom = G4(-876, -51, 219.5);
export const runTo = G4(-900, -51, 219.5);
export const runSpeed = 25;
/** 撞墙：身子中心撞上大道中墙南面（z 211）那一点，往北 22 格/秒、带一点往西（从北边看：人从墙后撞穿出来，碎块和尘冲着镜头喷，人从机位左边飞过去）；这一段墙是深板岩瓦、砖，3 格高 */
export const wallHitAt = G4(-903.5, -48, 211);
export const wallHitVel: readonly [number, number, number] = [-4, 22, 0];
/** 墙面裂纹：同一段墙的北面（z 210），从北往南撞上去，撞不穿（同撞墙一个机位，对比撞穿和撞不穿） */
export const crackHitAt = G4(-904.0, -48, 210);
/** 砸地：北边空地西段（深板岩地面） */
export const smashAt = G4(-889.5, -51, 217.5);

// 第二遍挪近（14.6 → 9.4 格，看的方向和原来差 2 度多，出图看过前面没挡）：碎块飞开 10～25 格能铺满画面，后面的墙还照得到
const blastCam: Cam = { pos: G4(-864.3, -49.0, 228.7), tgt: G4(-856.5, -49.6, 223.5), lens: 20 };
const boomWide: Cam = { pos: G4(-861.5, -47.2, 231), tgt: G4(-861.5, -49.6, 216.5), lens: 14 };
/** 撞墙、墙面裂纹同一个机位：墙北边，贴近廊道两根柱子（z 207 的 x −906、−902）中间那道口子正看那一段墙的北面（离口子越近，口子后面看得见的墙越宽） */
const wallCam: Cam = { pos: G4(-903.0, -46.9, 205.5), tgt: G4(-903.8, -48.2, 209.8), lens: 18 };

export const views: readonly View[] = [
  { name: '爆炸', note: '迫击炮落地炸开（威力 4）：闪光、动态光、冲击、炸坑碎块、火球黑烟、尘柱尘浪、火星余烬', kind: 'explosion', length: 2.2, key: 0.4, keyLabel: '炸', cam: blastCam },
  { name: '爆炸（黑暗压暗）', note: '同一机位、同一发：黑暗效果最暗那一下，夜视灯压到四成、雾收到 48 格，爆炸的动态光不压', kind: 'explosion', length: 2.2, key: 0.4, keyLabel: '炸', cam: blastCam, dark: true },
  { name: '音爆-蓄力近看', note: '蓄 1.7 秒：胸口冷青光越来越亮（照亮它和周围）、能量线打着旋往胸口收、尘被吸进去、地上细碎往上飘；出手崩开', kind: 'sonicBoom', length: 2.6, key: boomCharge + 1.7, keyLabel: '出手', cam: { pos: G4(-855.5, -48.6, 224.5), tgt: G4(-847, -49.2, 217.5), lens: 22 } },
  { name: '音爆-全程', note: '出手：亮芯 + 一串环 + 空气管子，波前一盏灯一路照亮两边；30 格外打中炸开，沿地面轰出一条沟，碎块和尘墙往两边翻', kind: 'sonicBoom', length: 3.4, key: boomCharge + 1.7, keyLabel: '出手', cam: boomWide },
  { name: '音爆-全程（黑暗压暗）', note: '同一机位、同一发：黑暗最暗那一下，蓄力的光、波前的灯、打中的闪照出来', kind: 'sonicBoom', length: 3.4, key: boomCharge + 1.7, keyLabel: '出手', cam: boomWide, dark: true },
  { name: '重落地', note: '李樱从 8 格高落下：一圈碎渣崩起、尘浪推开、放射裂纹和浅坑', kind: 'landing', length: 1.8, key: 0.6, keyLabel: '落地', cam: { pos: G4(-888.5, -48.4, 222.0), tgt: G4(-893.5, -50.4, 217.5), lens: 24 } },
  { name: '疾跑踩地', note: '李樱 25 米/秒往西跑：每步往后踢一撮碎渣和尘，强者每步一个带细裂纹的浅坑', kind: 'footsteps', length: 1.8, key: 0.3, keyLabel: '起跑', cam: { pos: G4(-889.5, -46.2, 226.0), tgt: G4(-889.5, -50.8, 219.5), lens: 18 } },
  { name: '撞墙（撞穿）', note: '人 22 格/秒从南往北撞穿大道中墙（从北边看）：一个身子大小的洞、碎块和尘往前喷、洞口一圈放射裂纹', kind: 'wallImpact', length: 1.8, key: 0.5, keyLabel: '撞上', cam: wallCam },
  { name: '砸地', note: '监守者一拳砸地：小坑、一圈碎渣按 16 格/秒往外掀起、地上一大圈放射裂纹、尘浪', kind: 'groundSmash', length: 2, key: 0.5, keyLabel: '砸', cam: { pos: G4(-889.5, -46.6, 226.5), tgt: G4(-889.5, -50.4, 217.5), lens: 22 } },
  { name: '墙面裂纹', note: '撞上墙没撞穿（墙 1 格厚，不砸坑）：碎渣往回崩、一股尘，黑色裂纹从撞点往外放射（原片 8:11）', kind: 'wallCracks', length: 1.6, key: 0.4, keyLabel: '撞上', cam: wallCam },
];

export const timeline = sequenceViews(views);
