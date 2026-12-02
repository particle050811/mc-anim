// 打击感核对的视图表（纯数据，段.ts 也读）：几个例子接着排（sequenceViews），各占 length 秒。
// 场子在古城4x（篇/古城寻卷/古城战局/几何.ts：x −907～−842、z 214～246，地面脚底 y −51 = 场景 z −1）。fx: false 是同一镜头不挂特效的对照（量每帧多花多少）。
import type { Cam } from '@engine/core/机位.ts';
import { sequenceViews } from '@engine/段/核对段.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';

export type ExampleKind = 'lightHit' | 'heavyHit' | 'explosion' | 'sonicBoom' | 'afterimage';
/** key：这个例子的关键时刻在视图里第几秒，左上角按它写「keyLabel ±几帧」（keyLabel 默认「命中」） */
export type View = { name: string; note: string; kind: ExampleKind; length: number; key: number; keyLabel?: string; cam: Cam; fx?: boolean };

/** 近战两人站的中点（地面）：轻击、重击各一处 */
export const fightCenter = G4(-861, -51, 229);
export const kickCenter = G4(-866, -51, 220.5);
/** 爆炸中心：离地半格 */
export const blastCenter = G4(-860, -50.5, 226);
/** 监守者脚底、音爆打到的人（史蒂夫）脚底：北边那条空地，往西 30 格 */
export const wardenFeet = G4(-846, -51, 217.5);
export const victimFeet = G4(-876, -51, 217.5);
/** 音爆：蓄力开始、出手（原版第 34 刻）在视图里第几秒 */
export const boomChargeSec = 0.1;
export const boomFireSec = boomChargeSec + 1.7;
/** 冲刺：从哪到哪、几秒 */
export const dashFrom = G4(-865, -51, 220.5);
export const dashTo = G4(-873, -51, 220.5);
export const dashSec: readonly [number, number] = [0.3, 0.6];

const sonicNear: Cam = { pos: [-136, 14.5, 2.5], tgt: [-129, 21.5, 0.8], lens: 28 };
const sonicWide: Cam = { pos: [-125, 4, 11], tgt: [-137, 22.5, 0], lens: 24 };
const blastCam: Cam = { pos: [-131, 22, 2], tgt: [-140, 14, 0], lens: 24 };
const dashCam: Cam = { pos: [-148, 25.4, 0.4], tgt: [-149, 19.5, -0.1], lens: 22 };

export const views: readonly View[] = [
  // 轻击从史蒂夫右肩后面看（东南边看接触点被李樱的左臂挡住）
  { name: '轻击', note: '史蒂夫一拳打在李樱胸口：0.6 格冲击、白火花、轻震 3 帧', kind: 'lightHit', length: 1, key: 0.4, cam: { pos: [-143.2, 8.9, 0.65], tgt: [-140.4, 11.1, 0.25], lens: 32 } },
  { name: '重击', note: '李樱一脚踢在史蒂夫身上：3 格冲击 + 径向模糊、暖白火花、重震 0.4 秒、打击停顿 3 帧', kind: 'heavyHit', length: 1, key: 0.4, cam: { pos: [-145.6, 13.5, 0.8], tgt: [-145.6, 19.5, 0.0], lens: 26 } },
  { name: '爆炸', note: '威力 4：闪光、原版 explosion 火球、poof 烟、橙火花、8 格冲击环、blastwave 地面环、震屏', kind: 'explosion', length: 1.2, key: 0.3, cam: blastCam },
  { name: '音爆-近', note: '监守者蓄 1.7 秒：胸口光、往里收的环；出手炸开、音爆环沿线飞（120 格/秒）', kind: 'sonicBoom', length: 3, key: boomFireSec, keyLabel: '出手', cam: sonicNear },
  { name: '音爆-全程', note: '同一发从东南高处看：30 格外打中史蒂夫（出手后 0.25 秒）', kind: 'sonicBoom', length: 3, key: boomFireSec, keyLabel: '出手', cam: sonicWide },
  { name: '残影', note: '李樱 0.3 秒冲 8 格：前 2/60～10/60 秒的残影，整体半透明、越老越淡', kind: 'afterimage', length: 1.2, key: dashSec[0], keyLabel: '起冲', cam: dashCam },
  { name: '音爆-全程（不挂特效）', note: '对照：同一镜头、同一动作，不挂特效', kind: 'sonicBoom', length: 3, key: boomFireSec, keyLabel: '出手', cam: sonicWide, fx: false },
  { name: '爆炸（不挂特效）', note: '对照：同一镜头，不挂特效', kind: 'explosion', length: 1.2, key: 0.3, cam: blastCam, fx: false },
  { name: '残影（不挂特效）', note: '对照：同一镜头、同一动作，不挂残影', kind: 'afterimage', length: 1.2, key: dashSec[0], keyLabel: '起冲', cam: dashCam, fx: false },
];

export const timeline = sequenceViews(views);
