// 投射物核对的视图表（纯数据，段.ts 也读）：几个例子接着排（sequenceViews），各占 length 秒；clock 把视图里的秒换成剧情秒（分段线性，慢放就是剧情秒走得慢）。
// 机位：固定的直接给 Cam；跟着箭、跟着弹的给 follow（画面里按那一刻的位置算）。戏和时刻见 场景.ts。
import type { Cam } from '@engine/core/机位.ts';
import { sequenceViews } from '@engine/段/核对段.ts';
import { cut, dodgeStart, volley, volleyTimes, windTimes } from './场景.ts';

export type Look = 'solid' | 'energy' | 'hybrid';
export type ViewKind = 'windChest' | 'windSkim' | 'volley' | 'dodge' | 'cut';
/** [视图秒, 剧情秒] 的折线 */
export type Clock = readonly (readonly [number, number])[];
export type Follow = { target: 'arrow' | 'mortar'; index?: number; back: number; side: number; up: number; ahead: number; lens: number };
export type View = { name: string; note: string; kind: ViewKind; length: number; clock: Clock; cam?: Cam; follow?: Follow; look?: Look; noShake?: boolean };

export const storyOf = (clock: Clock, tau: number) => {
  for (let i = 0; i + 1 < clock.length; i++) {
    const [a, sa] = clock[i]!;
    const [b, sb] = clock[i + 1]!;
    if (tau <= b || i + 2 === clock.length) return sa + ((sb - sa) * (tau - a)) / (b - a);
  }
  return clock[0]![1];
};

const R = windTimes.release;
const L = volleyTimes.launch;
/** 鼓风机近景：起转 1.2 秒原速，之后 0.25 倍慢放到放箭后 0.05 秒 */
const fanClock: Clock = [
  [0, windTimes.spinStart - 0.1],
  [1.2, R - 0.25],
  [2.2, R + 0.0],
  [2.6, R + 0.05],
];
const fanCam: Cam = { pos: [-178.2, 21.25, 0.55], tgt: [-178.95, 20.2, 0.22], lens: 40 };
const firstHit = Math.min(...volley.map((p) => p.end.sec));

export const views: readonly View[] = [
  { name: '风矢-实体', note: '机械动力鼓风机原样贴图、受光：起转（扇叶越转越快、糊成盘）→ 吸气 → 压缩光环 → 放箭', kind: 'windChest', look: 'solid', length: 2.6, clock: fanClock, cam: fanCam },
  { name: '风矢-能量虚影', note: '外壳淡淡加色 + 发光轮廓 + 扇叶加色发亮 + 肚里一团光', kind: 'windChest', look: 'energy', length: 2.6, clock: fanClock, cam: fanCam },
  { name: '风矢-混合', note: '实体 + 细发光轮廓 + 叶尖一圈光', kind: 'windChest', look: 'hybrid', length: 2.6, clock: fanClock, cam: fanCam },
  {
    name: '风矢-放箭慢放',
    note: '放箭前后 0.08 秒放成 1.6 秒（0.05 倍）：压缩光环收紧 → 一下闪光、两圈光环、一锥比箭快的气流线、冲击扭曲',
    kind: 'windChest',
    look: 'hybrid',
    length: 1.6,
    clock: [
      [0, R - 0.05],
      [1.6, R + 0.03],
    ],
    cam: { pos: [-181.0, 18.9, 0.75], tgt: [-176, 20.3, 0.2], lens: 26 },
  },
  {
    name: '风矢-跟箭',
    note: '机位贴着箭侧后方跟着飞（0.04 倍）：箭自转、螺旋风痕、细长尾迹、风套从箭身边往前超过去、沿路尘土和幽匿粒子被吹开',
    kind: 'windChest',
    look: 'hybrid',
    length: 1.6,
    clock: [
      [0, R + 0.01],
      [1.6, R + 0.074],
    ],
    follow: { target: 'arrow', back: 3.0, side: -5.0, up: 0.8, ahead: 0, lens: 32 },
  },
  {
    name: '风矢-全程',
    note: '原速：起转、放箭、0.18 秒飞 55 格打到东墙（打中只给事件，不画打中）',
    kind: 'windChest',
    look: 'hybrid',
    length: 2.2,
    clock: [
      [0, 0.2],
      [2.2, 2.4],
    ],
    cam: { pos: [-187, 23.5, 3.2], tgt: [-160, 19.5, -0.2], lens: 20 },
  },
  {
    name: '风矢-贴地',
    note: '往前下方射腿：离地越飞越低，风压在地上一路擦出金色火花、扬起尘（0.04 倍；对照原片 6:46～6:47）',
    kind: 'windSkim',
    look: 'hybrid',
    length: 1.6,
    clock: [
      [0, R + 0.035],
      [1.6, R + 0.1],
    ],
    cam: { pos: [-163.5, 21.2, -0.62], tgt: [-140, 19.8, -0.75], lens: 24 },
  },
  {
    name: '迫击炮-侧看',
    note: '五发齐射追往南跑的李樱（50 格/秒、比例导引 N=4、转向率 ≤200°/秒）：先张开再收拢，一发接一发打中（原速）',
    kind: 'volley',
    length: 2.2,
    clock: [
      [0, L - 0.2],
      [2.2, L + 2.0],
    ],
    cam: { pos: [-178, 1.5, 6.5], tgt: [-155, 20, 1], lens: 22 },
  },
  {
    name: '迫击炮-俯看',
    note: '同一轮从洞顶往下看：五条弹道先散开再往跑动的目标收',
    kind: 'volley',
    length: 2.2,
    clock: [
      [0, L - 0.2],
      [2.2, L + 2.0],
    ],
    cam: { pos: [-148, 19.9, 16.5], tgt: [-148, 20, -1], lens: 11 },
    noShake: true,
  },
  {
    name: '迫击炮-近景跟弹',
    note: '跟着第二发（0.3 倍）：苦力怕头原样、身后烟带、发光火星、绿色辉光，照亮地面',
    kind: 'volley',
    length: 1.6,
    clock: [
      [0, L + 0.12],
      [1.6, Math.min(firstHit, L + 0.6)],
    ],
    follow: { target: 'mortar', index: 1, back: 3.2, side: 2.2, up: 0.9, ahead: 2.5, lens: 26 },
  },
  {
    name: '迫击炮-擦过',
    note: '两发从左右两边包过来，他最后一刻往回闪 3.5 格：两发擦过去、失锁、拐不回来，扎到他身后地上炸（0.4 倍）',
    kind: 'dodge',
    length: 2.0,
    clock: [
      [0, dodgeStart - 0.35],
      [2.0, dodgeStart + 0.45],
    ],
    cam: { pos: [-177, 13, 3.0], tgt: [-169, 19, 0.3], lens: 26 },
  },
  {
    name: '迫击炮-劈开',
    note: '一发正对他来，离胸口 2 格时一刀劈开：两半被推开、从他两边飞过去，一半 0.12 秒后炸、一半熄了落地（0.15 倍）',
    kind: 'cut',
    length: 2.0,
    clock: [
      [0, cut.sec - 0.08],
      [2.0, cut.sec + 0.22],
    ],
    cam: { pos: [-157.2, 21.2, 0.55], tgt: [-159.6, 24.2, 0.35], lens: 26 },
  },
];

export const timeline = sequenceViews(views);
