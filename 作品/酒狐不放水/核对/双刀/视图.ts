// 双刀核对的视图表（纯数据，段.ts 也读）：一秒一个视图，第 i 个在第 60i 帧。看的是 物品/双刀/ 那两把：正侧面、四分之三、各处特写、入鞘、交叉、拿在酒狐双手里、换几种灯、转着看高光。
// 看刀的视图里刀横躺：刀尖（鞘尾）朝画面右边、刃口朝下，机位的眼、看用刀自己的像素 [沿刀长, 离镜头远, 往刀背]；看人的视图用场景坐标（单位格，Z 朝上，她朝 −Y 看镜头）。
import type { Vec3 } from '@engine/段/核对段.ts';
import type { DualBladeKey } from '../../物品/双刀/刀位.ts';

/** open 两臂张开、刀尖朝外；guard 两把在身前交叉架着 */
export type FoxStanceName = 'open' | 'guard';
/** 中性灰、下界的暗红、夜里的蓝、樱花教堂的粉 */
export type Backdrop = 'gray' | 'nether' | 'night' | 'sakura';
export type Subject =
  /** roll：绕刀长轴转几度（正 = 刀背往镜头倒） */
  | { kind: 'blade'; which: DualBladeKey; roll?: number }
  | { kind: 'sheath'; which: DualBladeKey; roll?: number; /** 插着刀；给数字是拔出来多少像素 */ blade?: boolean | number }
  | { kind: 'pair'; sheathed?: boolean }
  | { kind: 'crossed' }
  | { kind: 'fox'; pose?: FoxStanceName; /** 刀根、刀尖标上小球，核对锚点算得对不对 */ marks?: boolean }
  /** 右手横劈一刀，接库里现成的刀光拖尾和残影 */
  | { kind: 'slash' };
export type View = { name: string; note?: string; backdrop: Backdrop; glow?: number; eye: Vec3; target: Vec3; fov: number; subject: Subject };

const names: Record<DualBladeKey, string> = { hundredCurses: '泪之华', vergil: '閻魔刀' };
/** 整把侧面的机位：閻魔刀长一截，中心往刀尖挪一点，两头才都在画里 */
const whole = (which: DualBladeKey): Pick<View, 'eye' | 'target' | 'fov'> => {
  const x = which === 'vergil' ? 9.3 : 8.8;
  return { eye: [x, -40, 0.2], target: [x, 0, 0.2], fov: 23.4 };
};
const both = (make: (which: DualBladeKey, name: string) => View): View[] => (['hundredCurses', 'vergil'] as const).map((w) => make(w, names[w]));

export const views: readonly View[] = [
  { name: '并排-侧面', backdrop: 'gray', eye: [9, -40, 0], target: [9, 0, 0], fov: 24, subject: { kind: 'pair' } },
  ...both((which, n) => ({ name: `${n}-侧面`, backdrop: 'gray', ...whole(which), subject: { kind: 'blade', which } })),
  ...both((which, n) => ({ name: `${n}-柄和镡`, backdrop: 'gray', eye: [-0.4, -9.4, 0.5], target: [-0.4, 0, -0.5], fov: 34, subject: { kind: 'blade', which } })),
  ...both((which, n) => ({ name: `${n}-镡斜看`, backdrop: 'gray', eye: [7.5, -5.5, 2.4], target: [2.3, 0, 0], fov: 26, subject: { kind: 'blade', which } })),
  ...both((which, n) => ({ name: `${n}-刀尖`, backdrop: 'gray', eye: [which === 'vergil' ? 21 : 20, -6, 1.2], target: [which === 'vergil' ? 20.6 : 19.6, 0, 1.2], fov: 30, subject: { kind: 'blade', which } })),
  // 9
  ...both((which, n) => ({ name: `${n}-四分之三`, backdrop: 'gray', eye: [-9.5, -18.5, 8], target: [6.6, 0, -0.1], fov: 31, subject: { kind: 'blade', which } })),
  ...both((which, n) => ({ name: `${n}-入鞘`, backdrop: 'gray', eye: [8, -42, 0.2], target: [8, 0, -0.6], fov: 24, subject: { kind: 'sheath', which, blade: true } })),
  ...both((which, n) => ({ name: `${n}-鞘口近看`, backdrop: 'gray', eye: [1.2, -13, 1.6], target: [2.4, 0, -0.9], fov: 34, subject: { kind: 'sheath', which, blade: true } })),
  ...both((which, n) => ({ name: `${n}-鞘尾近看`, backdrop: 'gray', eye: [17.5, -11, 3.2], target: [16.4, 0, 0.9], fov: 34, subject: { kind: 'sheath', which, blade: true } })),
  // 17
  { name: '交叉', backdrop: 'gray', eye: [0, -50, 0], target: [0, 0, -0.1], fov: 28.5, subject: { kind: 'crossed' } },
  { name: '酒狐双手-正面', backdrop: 'gray', eye: [0, -6.4, 1.15], target: [0, 0, 0.85], fov: 26, subject: { kind: 'fox' } },
  { name: '酒狐双手-斜前', backdrop: 'gray', eye: [-4.2, -4.4, 1.7], target: [0, 0, 0.85], fov: 28, subject: { kind: 'fox' } },
  { name: '酒狐双手-背后', backdrop: 'gray', eye: [3.2, 5.2, 1.9], target: [0, 0, 0.85], fov: 28, subject: { kind: 'fox' } },
  { name: '酒狐双手-锚点', note: '小球是 握刀.tsx 的 foxBladePoints 算出来的：绿 = 刀光拖尾的根，黄 = 刀身出鎺处，红 = 刀尖，白 = 握点', backdrop: 'gray', eye: [0, -6.4, 1.15], target: [0, 0, 0.85], fov: 26, subject: { kind: 'fox', marks: true } },
  // 22
  { name: '并排-下界暗红', backdrop: 'nether', eye: [2, -30, 9], target: [8.5, 0, 0], fov: 32, subject: { kind: 'pair' } },
  { name: '并排-夜蓝', backdrop: 'night', eye: [2, -30, 9], target: [8.5, 0, 0], fov: 32, subject: { kind: 'pair' } },
  { name: '并排-樱粉', backdrop: 'sakura', eye: [2, -30, 9], target: [8.5, 0, 0], fov: 32, subject: { kind: 'pair' } },
  { name: '并排-微光关', backdrop: 'night', glow: 0, eye: [9, -40, 0], target: [9, 0, 0], fov: 24, subject: { kind: 'pair' } },
  { name: '并排-微光 3 倍', backdrop: 'night', glow: 3, eye: [9, -40, 0], target: [9, 0, 0], fov: 24, subject: { kind: 'pair' } },
  { name: '并排-入鞘', backdrop: 'gray', eye: [8, -44, 0], target: [8, 0, -0.8], fov: 26, subject: { kind: 'pair', sheathed: true } },
  // 28：绕刀长轴慢慢转，高光该沿刀身走
  ...[-24, -12, 0, 12, 24, 36].map((roll): View => ({ name: `转着看高光 ${roll} 度`, backdrop: 'gray', eye: [9 + roll * 0.25, -40, 0.2], target: [9, 0, 0.2], fov: 22, subject: { kind: 'blade', which: 'hundredCurses', roll } })),
  // 34
  ...both((which, n) => ({ name: `${n}-柄尾近看`, backdrop: 'gray', eye: [-9.5, -4.6, 1.6], target: [-3.6, 0, -0.4], fov: 30, subject: { kind: 'blade', which } })),
  ...both((which, n) => ({ name: `${n}-刀身近看`, backdrop: 'gray', eye: [9, -5.2, 0.4], target: [9.4, 0, 0.18], fov: 26, subject: { kind: 'blade', which } })),
  ...both((which, n) => ({ name: `${n}-半出鞘`, backdrop: 'gray', eye: [-4, -26, 6], target: [1.5, 0, 0], fov: 32, subject: { kind: 'sheath', which, blade: 7 } })),
  // 40
  { name: '酒狐架刀-正面', backdrop: 'gray', eye: [0, -6.0, 1.3], target: [0, 0, 1.05], fov: 28, subject: { kind: 'fox', pose: 'guard' } },
  { name: '酒狐架刀-斜前', backdrop: 'night', eye: [-3.4, -4.4, 1.5], target: [0, 0, 1.1], fov: 27, subject: { kind: 'fox', pose: 'guard' } },
  { name: '酒狐架刀-近景', backdrop: 'gray', eye: [-0.9, -2.9, 1.1], target: [0, 0, 1.0], fov: 26, subject: { kind: 'fox', pose: 'guard' } },
  // 43：另一面、刀背、刃口朝着镜头
  ...both((which, n) => ({ name: `${n}-另一面`, backdrop: 'gray', ...whole(which), subject: { kind: 'blade', which, roll: 180 } })),
  ...both((which, n) => ({ name: `${n}-鞘的另一面`, backdrop: 'gray', eye: [8, -42, 0.2], target: [8, 0, 0], fov: 24, subject: { kind: 'sheath', which, blade: true, roll: 180 } })),
  ...both((which, n) => ({ name: `${n}-刀背斜看`, backdrop: 'gray', eye: [-3, -9, 11], target: [5, 0, 0], fov: 34, subject: { kind: 'blade', which } })),
  { name: '并排-微光 8 倍', note: '蓄力、出招时用的强度', backdrop: 'night', glow: 8, eye: [9, -40, 0], target: [9, 0, 0], fov: 24, subject: { kind: 'pair' } },
  // 50：这一秒里 0～0.3 秒是一刀，看第 3014 帧前后
  { name: '挥刀-接刀光和残影', note: '刀光是 库/特效/夜幕刀光 的 BladeTrail，两点来自 foxBladePoints；淡影是 库/特效/残影', backdrop: 'night', glow: 2, eye: [0.4, -6.2, 1.5], target: [0, 0, 1.0], fov: 32, subject: { kind: 'slash' } },
];
