// 线缆和管道。搭的时候只记走向（一格一格的线）和装在哪一面的部件，全部机器放完后照邻居算接头：
// 同色 AE 线缆、同家管道互相接，碰到能收这种东西的机器自动插上，抽取头、总线、终端装在点名的那一面。算完换成 jiuhu_base 的线缆方块（酒狐基地方块包.py 有画法）。
// 规则照模组：AE 线缆不同色不通、fluix 通所有色，普通线缆 8 个频道、致密 32 个；通用机械的线缆、管子各接各的；pipez 要装抽取头才会从电池、储罐里往外抽。
import { type Builder, type Dir, directions, opposite, state, step } from './搭建.ts';
import { aeSide, deviceOf, portSide, type Resource } from './设备.ts';

export type AeColor = 'white' | 'orange' | 'magenta' | 'light_blue' | 'yellow' | 'lime' | 'pink' | 'gray' | 'light_gray' | 'cyan' | 'purple' | 'blue' | 'brown' | 'green' | 'red' | 'black' | 'fluix';
/** 存量监控器盯着哪样东西 */
export type Watched = 'catalyst' | 'infinity' | 'neutron' | 'crystal' | 'singularity' | 'star';
/** io 是高级 AE 的进出合一总线（一个频道，按过滤器往机器里送、别的往回收） */
export type AePart = 'import' | 'export' | 'io' | 'storage' | 'iface' | 'provider' | 'power' | `mon_${Watched}` | 'term' | 'craft' | 'pattern' | 'access' | 'anchor';
export type LineKind =
  | { family: 'ae'; color: AeColor; dense: boolean }
  | { family: 'mek'; tier: 'basic' | 'advanced' | 'elite' | 'ultimate'; type: 'universal_cable' | 'mechanical_pipe' | 'pressurized_tube' | 'logistical_transporter' }
  | { family: 'pipez'; type: 'universal' | 'energy' | 'fluid' | 'gas' | 'item' };

export const dense = (color: AeColor): LineKind => ({ family: 'ae', color, dense: true });
export const covered = (color: AeColor): LineKind => ({ family: 'ae', color, dense: false });
export const powerCable: LineKind = { family: 'mek', tier: 'ultimate', type: 'universal_cable' };
export const waterPipe: LineKind = { family: 'mek', tier: 'ultimate', type: 'mechanical_pipe' };
export const gasTube: LineKind = { family: 'mek', tier: 'ultimate', type: 'pressurized_tube' };
export const universalPipe: LineKind = { family: 'pipez', type: 'universal' };
export const energyPipe: LineKind = { family: 'pipez', type: 'energy' };

/** 这种线送什么 */
export const carries = (k: LineKind): readonly Resource[] => {
  if (k.family === 'ae') return [];
  if (k.family === 'mek') return k.type === 'universal_cable' ? ['power'] : k.type === 'mechanical_pipe' ? ['fluid'] : k.type === 'pressurized_tube' ? ['gas'] : ['item'];
  return k.type === 'universal' ? ['power', 'fluid', 'gas', 'item'] : k.type === 'energy' ? ['power'] : [k.type];
};

const aeNames: Record<AeColor, string> = {
  white: '白', orange: '橙', magenta: '品红', light_blue: '淡蓝', yellow: '黄', lime: '黄绿', pink: '粉', gray: '灰', light_gray: '淡灰', cyan: '青', purple: '紫', blue: '蓝', brown: '棕', green: '绿', red: '红', black: '黑', fluix: '福鲁伊克斯',
};
const mekNames = { universal_cable: '通用线缆', mechanical_pipe: '机械管道', pressurized_tube: '加压管道', logistical_transporter: '物流管道' } as const;
const pipezNames = { universal: '万能管道', energy: '能量管道', fluid: '流体管道', gas: '气体管道', item: '物品管道' } as const;
/** 给人看的线名 */
export const lineName = (k: LineKind) => (k.family === 'ae' ? `${aeNames[k.color]}色${k.dense ? '致密' : '包层'}线缆` : k.family === 'mek' ? `通用机械${mekNames[k.type]}` : `pipez ${pipezNames[k.type]}`);

export type LineCell = { x: number; y: number; z: number; kind: LineKind; parts: Partial<Record<Dir, AePart>>; extract: Set<Dir>; cut: Set<Dir>; /** 算完的接法 */ links: Partial<Record<Dir, 'line' | 'device' | 'part' | 'extract'>> };
type Point = readonly [number, number, number];

export class Lines {
  readonly cells = new Map<string, LineCell>();
  private readonly b: Builder;
  constructor(b: Builder) {
    this.b = b;
  }

  static key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  at(x: number, y: number, z: number) {
    return this.cells.get(Lines.key(x, y, z));
  }

  /** 沿折线放一条线，相邻两点只差一个轴。经过自己已经放过的同种线就接上，碰到别的东西报撞格 */
  run(kind: LineKind, ...points: Point[]) {
    const place = (x: number, y: number, z: number) => {
      const k = Lines.key(x, y, z), had = this.cells.get(k);
      if (had) {
        if (JSON.stringify(had.kind) !== JSON.stringify(kind)) this.b.put(x, y, z, `线路:${JSON.stringify(kind)}`);
        return;
      }
      this.b.put(x, y, z, `线路:${JSON.stringify(kind)}`);
      this.cells.set(k, { x, y, z, kind, parts: {}, extract: new Set(), cut: new Set(), links: {} });
    };
    place(...(points[0] as [number, number, number]));
    for (let i = 1; i < points.length; i++) {
      const [x0, y0, z0] = points[i - 1]!, [x1, y1, z1] = points[i]!;
      const d = [Math.sign(x1 - x0), Math.sign(y1 - y0), Math.sign(z1 - z0)] as const;
      if (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) > 1) throw new Error(`线路拐弯要一段一段给：(${x0},${y0},${z0}) → (${x1},${y1},${z1})`);
      const n = Math.abs(x1 - x0) + Math.abs(y1 - y0) + Math.abs(z1 - z0);
      for (let t = 1; t <= n; t++) place(x0 + d[0] * t, y0 + d[1] * t, z0 + d[2] * t);
    }
    return this;
  }

  private need(x: number, y: number, z: number) {
    const c = this.at(x, y, z);
    if (!c) throw new Error(`(${x}, ${y}, ${z}) 没有线缆，装不了部件`);
    return c;
  }
  part(x: number, y: number, z: number, side: Dir, p: AePart) {
    this.need(x, y, z).parts[side] = p;
    return this;
  }
  /** 装抽取头：从那一面的电池、储罐、接口里往外抽 */
  extract(x: number, y: number, z: number, side: Dir) {
    this.need(x, y, z).extract.add(side);
    return this;
  }
  /** 用扳手断开这一面 */
  cut(x: number, y: number, z: number, side: Dir) {
    this.need(x, y, z).cut.add(side);
    return this;
  }

  private joins(a: LineKind, c: LineKind) {
    if (a.family === 'ae' && c.family === 'ae') return a.color === c.color || a.color === 'fluix' || c.color === 'fluix';
    if (a.family === 'mek' && c.family === 'mek') return a.type === c.type;
    return a.family === 'pipez' && c.family === 'pipez' && a.type === c.type;
  }

  /** 照邻居算每格的接头，换成真方块 */
  resolve() {
    this.b.part = '线路';
    for (const c of this.cells.values())
      for (const d of directions) {
        const [dx, dy, dz] = step[d], n = this.at(c.x + dx, c.y + dy, c.z + dz);
        if (c.parts[d]) {
          c.links[d] = 'part';
          continue;
        }
        if (c.cut.has(d)) continue;
        if (n) {
          if (!n.parts[opposite[d]] && !n.cut.has(opposite[d]) && this.joins(c.kind, n.kind)) c.links[d] = 'line';
          continue;
        }
        const there = this.b.get(c.x + dx, c.y + dy, c.z + dz), dev = deviceOf(there);
        if (!dev) continue;
        if (c.kind.family === 'ae') {
          if (aeSide(there, opposite[d])) c.links[d] = 'device';
        } else if (carries(c.kind).some((r) => portSide(there, r, opposite[d]))) c.links[d] = c.extract.has(d) ? 'extract' : 'device';
      }
    for (const c of this.cells.values()) this.b.put(c.x, c.y, c.z, this.stateOf(c), 'solid', true);
  }

  private stateOf(c: LineCell) {
    const k = c.kind, props: Record<string, string> = {};
    if (k.family === 'ae') {
      const linked = directions.filter((d) => c.links[d]);
      for (const d of directions) {
        const l = c.links[d], [dx, dy, dz] = step[d];
        if (!l) props[d] = 'none';
        else if (l === 'part') props[d] = c.parts[d]!;
        else if (l === 'device') props[d] = k.dense && deviceOf(this.b.get(c.x + dx, c.y + dy, c.z + dz))?.ae === 'source' ? 'dense' : 'collar';
        else {
          const n = this.at(c.x + dx, c.y + dy, c.z + dz)!.kind;
          props[d] = k.dense && n.family === 'ae' && n.dense ? 'dense' : 'thin';
        }
      }
      // 只有正对着的两头、又都是同样粗细的线：画成直通的一根
      const straight = linked.length === 2 && opposite[linked[0]!] === linked[1] && linked.every((d) => props[d] === (k.dense ? 'dense' : 'thin'));
      props.shape = straight ? (linked.includes('east') ? 'x' : linked.includes('up') ? 'y' : 'z') : 'core';
      if (straight) for (const d of linked) props[d] = 'none';
      return state(`jiuhu_base:ae_${k.dense ? 'dense' : 'covered'}_${k.color}`, props);
    }
    for (const d of directions) {
      const l = c.links[d];
      if (k.family === 'mek') props[d] = !l ? 'none' : l === 'line' ? 'pipe' : l === 'extract' ? 'pull' : 'push';
      else props[d] = !l ? 'none' : l === 'extract' ? 'extract' : 'pipe';
    }
    return state(k.family === 'mek' ? `jiuhu_base:mek_${k.tier}_${k.type}` : `jiuhu_base:pipez_${k.type}`, props);
  }
}
