// 舞台选点：各镜头站在「雪谷血肉」「雪谷封山」（同一片地、同一原点）的哪里、画面里侧朝哪边。找法和每处的样子见 导览.md。
// 纯模块，只引类型：anim world ground 在 Node 里直接读 stages、groundAreas 生成 高度.生成.ts，改了选点要重跑那条命令。
import type { V3 } from '@engine/core/坐标.ts';
import type { Stage } from '../手书/舞台.ts';

/** 山脚中心，和头坐着的那一层截面（游戏 y 252 的顶面）的中心，场景坐标 */
export const mountain = { base: [-415.4, 662.6, 30] as V3, crown: [-415.4, 662.6, 189] as V3 };

const toDeg = 180 / Math.PI;
/** 里侧（+y）正对山轴 */
const inward = ([x, y, z]: V3): Stage => ({ at: [x, y, z], heading: Math.atan2(x - mountain.base[0], mountain.base[1] - y) * toDeg });
/** 右边（+x）正对山轴 */
const rightward = ([x, y, z]: V3): Stage => ({ at: [x, y, z], heading: Math.atan2(mountain.base[1] - y, mountain.base[0] - x) * toDeg });

export const stages = {
  /** 干净雪原：身后两格外一道一格高的雪坎，左后一棵云杉，远处冰封山峰 */
  walk1: { at: [-896, 324, 54], heading: 270 },
  /** 刚开始染：云杉林边的平地，脉络一片一片，雪还占大半，左边一棵云杉染了几块，远处一排尖峰 */
  walk2: { at: [-947, 322, 65], heading: 0 },
  /** 大半是血肉：平地上铺满脉络，对面整片坡和谷底都长成了肉；x 0～5、y 2～6 是平的，留给酸液池 */
  walk3: { at: [-1068, 284, 56], heading: 0 },
  /** 肉山西南脚：脚下全是血肉，右后是肉壁，左后是副塔，中间漏一线天 */
  walk4: { at: [-470, 603, 27], heading: 0 },
  /** 山东脚的血肉平地，三十来米外是占满画面的肉壁 */
  standoff: { at: [-324, 633, 30], heading: 90 },
  /** S05～S07 的对峙：往里、往右各挪几米，脚下全是血肉、没有雪草，镜头前也没有高出来的肉块（standoff 左前那块挡掉画面左下三分之一）。肉壁近一米，S08 的巨眼会埋进去，所以 S08 还站 standoff */
  faceoff: { at: [-332, 643, 30], heading: 90 },
  /** 往里再走九米，肉壁在二十米外 */
  wall: { at: [-333, 634, 30], heading: 90 },
  /** 大全景，山轴在正前方 207 米；主角站的雪脊见 wideKnoll */
  wide: inward([-276, 815, 23]),
  /** 西面雪坡上仰看山顶：斜距 162 米、仰角 32 度，山顶在画面左上 */
  lookup: { at: [-552, 681, 114], heading: 248 },
  /** 决战：原点是泰坦脚下，山轴在 +x 140 米 */
  battle: rightward([-276, 677, 30]),
} satisfies Record<string, Stage>;

/** 大全景里给主角站的小雪脊，舞台坐标。原点那里的地面在画面下沿以外，站原点拍不到 */
export const wideKnoll: V3 = [-6, 17, 6];

/** 高度表盖多大一块，舞台坐标 [x0, y0, x1, y1]；没写的是默认那一块（出图命令里定） */
export const groundAreas: Partial<Record<keyof typeof stages, readonly [number, number, number, number]>> = {
  battle: [-40, -56, 110, 32],
};
