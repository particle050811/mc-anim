// 星盘（纯数据）：整棵合成树摆成一颗八角星，就是无尽催化剂那个图标的样子，学 ATM10 之星任务书的排法。正中催化剂四格宽，八样料各两格半、紧贴着围一圈，再外面一样东西一个一格的小节点，排满八个角。
// 坐标是树的坐标（版式.ts），原点在正中。哪一格归哪样料照底下这张图：数字是 rays 里第几道，正中 9×9 空着给催化剂和八样料。料多的往旁边凹处匀。
import { ores, rays, essence, type Stuff } from './版式.ts';

/** 一格多宽；小节点、八样料、正中催化剂的图标一格像素多大（框是 20 或 22 格） */
export const nodePitch = 36, nodeCell = nodePitch / 21.5, mainCell = (2.5 * nodePitch - 3) / 22, coreCell = (4 * nodePitch - 3) / 22;
/** 八样料离正中多远（横竖都是这么远，斜的四样正好在四个角上） */
export const seatAt = 3.25 * nodePitch;
export const seatOf = ({ dir: [dx, dy] }: { dir: readonly [number, number] }) => [dx * seatAt, dy * seatAt] as const;

const owners = [
  '          0          ',
  '         101         ',
  '         101         ',
  '   77   71011   11   ',
  '   777  71111  111   ',
  '    7777711111111    ',
  '     7         1     ',
  '     7         1     ',
  '   777         111   ',
  ' 77777         22111 ',
  '666444         222222',
  ' 44444         44444 ',
  '   444         444   ',
  '     4         4     ',
  '     4         4     ',
  '    4444444444434    ',
  '   454  44444  433   ',
  '   54   44444   33   ',
  '         444         ',
  '         444         ',
  '          4          ',
] as const;

/** 小节点：图标、要几份（一份不写）、归哪样料、落在哪道角里、离正中几格、是不是最外圈 */
export type StarNode = { x: number; y: number; icon: string; count: number; owner: number; side: number; far: number; outer: boolean };
type Spot = { x: number; y: number; far: number };
const spots: readonly (readonly Spot[])[] = rays.map((_, k) => owners.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === String(k) ? [{ x: c - 10, y: r - 10, far: Math.hypot(c - 10, r - 10) }] : []))).sort((a, b) => a.far - b.far));
const nodeAt = ({ x, y, far }: Spot, [icon, count]: Stuff, owner: number, outer = Math.max(Math.abs(x), Math.abs(y)) >= 7): StarNode => ({ x: x * nodePitch, y: y * nodePitch, icon, count, owner, side: ((Math.round((Math.atan2(x, -y) / Math.PI) * 4) % 8) + 8) % 8, far, outer });

/** 奇点那道：二十七样精华是最外圈，下单以后往下掉。前排九样各占一列（正中绿宝石在星尖上），线才不打架；其余十八样照左右排开 */
const eternal = 4, bottomOf = (column: number) => spots[eternal]!.filter((s) => s.x === column).reduce((a, b) => (b.y > a.y ? b : a));
const front = Array.from({ length: 9 }, (_, i) => bottomOf(i - 4)), others = spots[eternal]!.filter((s) => !front.includes(s));
const back = others.slice(-18).sort((a, b) => a.x - b.x || a.y - b.y);
/** 第 i 种奇点的精华在星盘上的哪一格 */
export const essenceNodes: readonly StarNode[] = ores.map((_, i) => nodeAt(i >= 18 ? front[i - 18]! : back[(i % 9) * 2 + Math.floor(i / 9)]!, [essence(i), 1], eternal, true));
/** 从外往里排，画的时候里面的压着外面的 */
export const starNodes: readonly StarNode[] = [
  ...rays.flatMap((r, k) => (k === eternal ? others.slice(0, -18).map((s, i) => nodeAt(s, r.near[i]!, k)) : [...r.near, ...r.far].map((stuff, i) => nodeAt(spots[k]![i]!, stuff, k)))),
  ...essenceNodes,
].sort((a, b) => b.far - a.far);
