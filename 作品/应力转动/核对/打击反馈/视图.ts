// 打击反馈核对的视图表（纯数据，段.ts 也读）：古城场子里摆两个人，每一种打中、每一种招式碰上各一个例子，接着排（sequenceViews），各占 length 秒，key 是打中那一刻在视图里第几秒。
// 场子：借刀/地点.ts 的 arena。这一截地面是平的（anim world slice 古城放大幽匿-20260930 量过：z 223～225、x −871～−862 和 −860～−855 脚底 y −51 = 场景 z −1），
//   x ≤ −872 是一整面高墙（东面在 x −871 = 场景 x −151），撞墙的两个例子往西撞它。机位照打戏记忆：广角 16～22mm、离接触点 3～5 格、在动作线侧面（南边）。
//   踢飞那一例要看完整条飞、落、滑：机位挪到北边空地（z 215～220 平地）高 3.5 格往南拍，南边 x −855、z 228 那根三格高的柱子会挡住滑行
import type { Cam } from '@engine/core/机位.ts';
import { sequenceViews } from '@engine/段/核对段.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';

export type ExampleKind = 'bladeLight' | 'bladeMedium' | 'kickFly' | 'finisherWall' | 'wallSlide' | 'parry' | 'clash' | 'shieldBlade' | 'shieldFist' | 'arrowWarden' | 'cleave' | 'shieldLook';
export type View = { name: string; note: string; kind: ExampleKind; length: number; key: number; cam: Cam };

/** 两处站位（脚底，场景坐标）：A 靠西墙（撞墙、踢飞往东滑），B 在东边空地 */
export const stageA = G4(-863.5, -51, 223.5);
export const stageB = G4(-857.5, -51, 223.5);
/** 地面（场景 z） */
export const floorZ = stageA[2];
/** 西墙东面（场景 x）：x ≤ −872 的整面墙 */
export const westWallX = -871 + 720;

const at = (p: readonly number[], d: readonly number[]): [number, number, number] => [p[0]! + d[0]!, p[1]! + d[1]!, p[2]! + d[2]!];
// 接触点大约在胸口高（脚底上 1.25）：机位都对着这一带
const chestA = at(stageA, [0, 0, 1.25]);
const chestB = at(stageB, [0, 0, 1.25]);

export const views: readonly View[] = [
  { name: '刀砍人·轻（0.6）', note: '横斩扫过黄叛胸口：白核 1 帧、钢火星约 90 颗、1.4 格亮边冲击环、暗红碎块；受击往后一缩、红 0.18 秒', kind: 'bladeLight', length: 1.2, key: 0.4, cam: { pos: at(chestB, [-0.1, -3.2, 0.25]), tgt: at(chestB, [-0.95, 0, -0.05]), lens: 20 } },
  { name: '刀砍人·中（1.2）', note: '同一刀，中档：白核 2 帧、火星约 230 颗、2.4 格冲击环、暗红碎块 90 多块、灯照亮四周；人被推退半步', kind: 'bladeMedium', length: 1.2, key: 0.4, cam: { pos: at(chestB, [-0.1, -3.2, 0.25]), tgt: at(chestB, [-0.95, 0, -0.05]), lens: 20 } },
  { name: '回旋踢飞（2.0）', note: '踢中胸口重档：黄叛 19 米/秒飞出去、翻滚、落地弹一下、贴地滑行（铲出火星、扬尘、地上一道擦痕）', kind: 'kickFly', length: 2, key: 0.4, cam: { pos: at(stageA, [8.5, 7.5, 3.5]), tgt: at(stageA, [7, 0, 0.4]), lens: 18 } },
  { name: '终结一击撞穿墙（3.0）', note: '终结档：白核 3 帧 + 星芒、700 多颗火星、6 格冲击环、黑白反色帧（+1～+6 两帧一翻）、屏幕裂纹；40 米/秒撞进西墙（给 wallHit 事件，碎墙归爆炸环境那一路）', kind: 'finisherWall', length: 2, key: 0.4, cam: { pos: at(chestA, [2.6, -3.9, 0.3]), tgt: at(chestA, [-2.6, 0.4, -0.2]), lens: 16 } },
  { name: '撞墙贴墙滑下（1.6）', note: '撞不穿（breakable: false）：撞上墙那一下冒尘、闪光，贴着墙滑到地上', kind: 'wallSlide', length: 2, key: 0.4, cam: { pos: at(stageA, [-1.2, -5, 1.6]), tgt: at(stageA, [-5.6, 0, 0.9]), lens: 18 } },
  { name: '刀磕箭（1.2）', note: '80 米/秒的箭磕在刀上：火花沿刀刃一溜、刀刃一道亮线、箭打着转往上弹飞', kind: 'parry', length: 1.2, key: 0.4, cam: { pos: at(chestB, [0.55, -2.7, 0.15]), tgt: at(chestB, [-0.75, 0.2, 0.1]), lens: 18 } },
  { name: '刀对爪（2.0）', note: '李樱的刀和监守者的爪硬碰：一大扇金火星压在两人之间、两边被推开', kind: 'clash', length: 1.2, key: 0.4, cam: { pos: at(chestB, [-0.9, -4.2, 0.4]), tgt: at(chestB, [-1.3, 0, 0.1]), lens: 18 } },
  { name: '刀砍护盾两下', note: '第一刀砍出刀口、裂纹往外爬、盾面波纹；第二刀（+0.45 秒）整面碎成发光碎片，碎片带光散开', kind: 'shieldBlade', length: 1.6, key: 0.4, cam: { pos: at(chestB, [-0.5, -3.9, 0.2]), tgt: at(chestB, [-1.7, 0, 0.05]), lens: 20 } },
  { name: '拳打护盾（2.6）', note: '监守者一拳：拳心放射裂纹，重拳当下就碎', kind: 'shieldFist', length: 1.2, key: 0.4, cam: { pos: at(chestB, [-0.6, -4.6, 0.6]), tgt: at(chestB, [-1.6, 0, 0.3]), lens: 18 } },
  { name: '箭扎进监守者（1.6）', note: '箭扎进胸口：幽匿青火星一圈、箭杆抖', kind: 'arrowWarden', length: 1.2, key: 0.4, cam: { pos: at(stageB, [3.4, -4.4, 2.2]), tgt: at(stageB, [0.5, 0, 1.6]), lens: 20 } },
  { name: '刀劈炮弹（1.8）', note: '下劈劈开飞来的苦力怕炮弹：切口一道亮线、火星沿切面喷（两半归投射物那一路）', kind: 'cleave', length: 1.2, key: 0.4, cam: { pos: at(chestB, [0.2, -3.0, 0.3]), tgt: at(chestB, [-0.9, 0.1, 0.0]), lens: 18 } },
  { name: '护盾原样', note: '铁魔法护盾术原样（MagicShield，照 jar：加色蓝噪点八角片，贴图每秒漂 0.6 个贴图宽）', kind: 'shieldLook', length: 1, key: 0.5, cam: { pos: at(chestB, [-0.2, -3.4, 0.2]), tgt: at(chestB, [-1.7, 0, 0.05]), lens: 22 } },
];

export const timeline = sequenceViews(views);
