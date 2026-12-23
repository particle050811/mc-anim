// 特效核对的视图表（纯数据，段.ts 也读）：一秒一个视图，一秒里那一种特效从头放两三遍，酒狐站在旁边当比例尺。坐标照场景约定（Z 朝上，单位格），原点在地面上。
import type { CheckShot } from '@engine/段/核对段.ts';

export type EffectName = 'arcs' | 'lines' | 'looks' | 'stream' | 'burst' | 'hit' | 'whirl' | 'whirlRun' | 'trail' | 'rock' | 'rockCut' | 'spark' | 'sparkRun' | 'cage' | 'throw' | 'snap' | 'unhurt' | 'flurry' | 'hurt';
export type View = CheckShot & { name: string; note: string; effect: EffectName; /** 酒狐站在哪，不给就不画 */ fox?: readonly [number, number]; /** 连着演的一场，这一格从那场的第几秒放起 */ start?: number; /** 天光（同 光色.ts），不给就是火光半旺、天压两成 */ mood?: { dim: number; ember: number } };

export const views: readonly View[] = [
  { name: '大圆弧刀光', note: 'cutArc：每 0.5 秒一刀，半径 3 格', effect: 'arcs', eye: [0, -13, 3.6], target: [0, 0, 3.5], fov: 40, fox: [0, 0] },
  { name: '斩线', note: 'cutLine：第一下不给颜色，冷白配蓝；第二下只给蓝', effect: 'lines', eye: [0, -13, 3], target: [0, 0, 2.8], fov: 40, fox: [0, 0] },
  { name: '六种质感', note: '从上到下：blade、wind、comet、fire、beam、bolt，半宽 0.35 格', effect: 'looks', eye: [0, -11, 3], target: [0, 0, 3], fov: 40, fox: [-5.4, 0] },
  { name: '跑起来的两缕光', note: 'dashStrands：一缕冷白一缕蓝，八字形来回，最快 40 格每秒', effect: 'stream', eye: [0, -17, 4], target: [0, 0, 2.6], fov: 42 },
  { name: '星芒', note: '每 0.5 秒一下：strength 1 四面八方、strength 1 往右喷', effect: 'burst', eye: [0, -11, 2.6], target: [0, 0, 2.2], fov: 42, fox: [0, 0.6] },
  { name: '砍中一下', note: 'cutLine + cutArc + 星芒 strength 2', effect: 'hit', eye: [0, -17, 4], target: [0, 0, 3.2], fov: 42, fox: [0, 0.6] },
  { name: '旋风：站着，带花瓣', note: '淡白、三成力；花瓣由 whirlGusts 交给 PetalField，0.75 秒收', effect: 'whirl', eye: [0, -8.5, 1.9], target: [0, 0, 1.7], fov: 42 },
  { name: '旋风：跑起来', note: '同一团加两缕光，26 格每秒往右跑，镜头跟着', effect: 'whirlRun', eye: [-2, -8.5, 1.9], target: [-1.5, 0, 1.5], fov: 46 },
  { name: '刀迹', note: 'ColorTrail：每 0.5 秒一刀，右手紫、左手蓝，照真实刀位', effect: 'trail', eye: [-1.6, -5.6, 1.7], target: [0, 0, 1.15], fov: 38 },
  { name: '火陨石', note: '直径 3.2、1.8、1.2 格，斜着砸过去', effect: 'rock', eye: [0, -12, 3.4], target: [0, 0, 3.2], fov: 44, fox: [-3.6, 0] },
  { name: '火陨石：迎面劈开', note: '直径 2.4 格，0.45 秒竖着一刀，两半从两边过去', effect: 'rockCut', eye: [1.1, -4.6, 1.9], target: [-0.1, 2, 1.5], fov: 58, fox: [0, 0] },
  { name: '刀上的电', note: 'bladeSpark：右手紫、左手蓝，strength 1，外加旋风', effect: 'spark', eye: [0, -6.4, 1.9], target: [0, 0, 1.75], fov: 42 },
  { name: '刀上的电：近看', note: '右手那把，不加旋风', effect: 'sparkRun', eye: [-1.7, -2.6, 1.9], target: [-1.15, 0, 1.75], fov: 42 },
  { name: '结界烧人', note: 'CageFire：0.1 秒冲进去，0.6 秒被弹飞，火再追 0.35 秒', effect: 'cage', eye: [9.5, 8.5, 3.6], target: [0, 1.4, 1.4], fov: 52 },
  { name: '结界烧人：近景', note: '同一回，镜头在结界里，照双刀第 8 小节的机位', effect: 'cage', eye: [-1.83, 3.44, 1.35], target: [-0.65, 0, 1.2], fov: 50 },
  ...[0, 1, 2, 3].map((start): View => ({ name: '结界的轨：侧面', note: `第 ${start} 秒起：0.3 收到杖尖，0.72 甩出去，1.06 罩严，1.75 人没了，2.9 灭`, effect: 'throw', start, eye: [15.5, 3.4, 3.6], target: [0, 6.4, 2.2], fov: 60 })),
  { name: '结界的轨：迎面罩下来', note: '同一场第 0.6 秒起，镜头在被罩的人背后', effect: 'throw', start: 0.6, eye: [1.3, 15.4, 1.55], target: [-0.35, 0, 1.75], fov: 56 },
  ...[0, 1].map((start): View => ({ name: '套回来收紧、一刀切开', note: `第 ${start} 秒起：0.2 啪地收到 3 格，1.15 切开`, effect: 'snap', start, eye: [2.6, 8.4, 2], target: [0, 0, 1.5], fov: 50 })),
  { name: '没伤', note: 'UnhurtHits：0.1 横斩、0.5 上挑、0.85 往左下，power 1', effect: 'unhurt', eye: [3.7, -3.1, 1.75], target: [0, -0.62, 1.2], fov: 42, mood: { dim: 0.2, ember: 1 } },
  { name: '真打中（对照）', note: '同样三刀，金色星芒 strength 1', effect: 'hurt', eye: [3.7, -3.1, 1.75], target: [0, -0.62, 1.2], fov: 42, mood: { dim: 0.2, ember: 1 } },
  ...[0, 1].map((start): View => ({ name: '没伤：连剁十四刀', note: `第 ${start} 秒起，最密的一阵 0.1 秒一刀`, effect: 'flurry', start, eye: [3.7, -3.1, 1.75], target: [0, -0.62, 1.2], fov: 42, mood: { dim: 0.2, ember: 1 } })),
  { name: '没伤：天压得更暗', note: '同样三刀，dim 0.65，看烟跟不跟着暗', effect: 'unhurt', eye: [3.7, -3.1, 1.75], target: [0, -0.62, 1.2], fov: 42, mood: { dim: 0.65, ember: 1 } },
];
