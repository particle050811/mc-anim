// 亚波伦招式核对：总表一页六招，每招正面、四分之三侧各一个；翅膀的样子一页六种，正面、斜后方各一个；表情一页六张脸；连帧一页一招，从左到右、从上到下是时间。格子下面写键和一句说明，别的路照着挑。纯数据，段.ts 也读。
import type { V3 } from '@engine/core/坐标.ts';
import type { Puff } from '@库/特效/烟尘计划.ts';
import { herFaceAt, type HerFace, type HerFaceKey, type HerFacePose } from '../../角色/亚波伦表情.ts';
import { cheekHolds, cheekPose, type HerKey, type HerPoseName } from '../../角色/亚波伦招式.ts';
import { wingBeat, wingFlaps, type WingKey, type WingName } from '../../角色/亚波伦翅膀.ts';
import { herVolley } from '../../角色/亚波伦机枪箭.ts';
import { gestureSec, herGesture, herPin, spinStrike, twirl, type HerGestureName } from '../../角色/亚波伦小动作.ts';

/** 一格：站在哪一列哪一排、朝哪、哪一刻、招式怎么排；dummy 是对面站着的假人离多远；smoke 是烟；releases 是松弦的时刻，画上刚离弦的箭；wings 是另外给翅膀排的 */
export type Cell = { label: string; note: string; col: number; row: number; yaw: number; t: number; keys: readonly HerKey[]; face?: HerFace | HerFacePose; dummy?: number; smoke?: readonly Puff[]; releases?: readonly number[]; wings?: readonly WingKey[] };
/** 格子之间横竖各隔多远（格），画面正中对着多高。格子窄的是近看脸：不画杖和头上的眼形环 */
export type Grid = { cols: number; across: number; down: number; middle: number };
export const isClose = (g: Grid) => g.across < 2;
export type View = { name: string; cells: readonly Cell[]; grid: Grid };
const bodies: Grid = { cols: 6, across: 2.9, down: 4.3, middle: 0.6 }, heads: Grid = { cols: 3, across: 0.94, down: 0.79, middle: 1.55 }, near: Grid = { cols: 6, across: 2.05, down: 3.05, middle: 0.95 };
/** 第几列第几排的脚底在哪。近看脸时后一排往镜头这边挪，帽子盖住前一排的身子 */
export const footOf = (c: Pick<Cell, 'col' | 'row'>, g: Grid): V3 => [(c.col - (g.cols - 1) / 2) * g.across, isClose(g) ? -c.row * 3 : 0, (0.5 - c.row) * g.down - (isClose(g) ? 0 : 0.1)];

/** 表里每一招一句话说清是什么 */
const notes: Record<HerPoseName, string> = {
  block: '横杖架刀', sweepWind: '横抡·预备', sweepEnd: '横抡·收势', slamWind: '抡圆了砸·预备', slamEnd: '抡圆了砸·砸下', butt: '杖尾往前戳',
  pushWind: '推气浪·预备', push: '左手推出气浪', stomp: '杖尾拄地', snap: '打响指', spread: '两手摊开', dust: '掸肩', glance: '低头瞥一眼',
  beckon: '勾手指', reel: '挨刀后仰', legCoil: '旧：翅骨竖起', legStab: '旧：翅骨前刺', legShield: '旧：翅骨挡在身前', wrapUp: '缩起来，翅膀裹住自己',
  blockHigh: '举杖横架头顶', blockRight: '竖杖拨右边', blockLeft: '竖杖拨左边', guardBack: '反手架在背后', slipRight: '侧身让过·转右', slipLeft: '侧身让过·转左',
  thrustWind: '杖当枪刺·预备', thrustEnd: '杖当枪刺·送出', backhandWind: '反抡·预备', backhandEnd: '反抡·收势', riseWind: '上挑·预备', riseEnd: '上挑·收势',
  callHigh: '双手举杖引雷', castWind: '叉腰挥法术·扬', castEnd: '叉腰挥法术·挥', dropWind: '半空踩下·收腿', dropEnd: '半空踩下·跺', skid: '被震退往后滑',
  stagger: '打空了趔趄', catch: '左手接住', crush: '攥住捏碎', startle: '惊住，翅膀炸开', pinBlade: '杖尖点住刀', brim: '捏帽檐', nails: '看指甲', yawn: '打哈欠', hairFlip: '撩头发',
  handOver: '把杖递到身侧', handedOver: '杖浮住了，手还没收', bowDraw: '天启长弓·拉满', bowLoose: '天启长弓·松弦', cheeks: '呲牙：两手顶着腮，杖浮在身边',
};
const faceNotes: Record<HerFace, string> = {
  calm: '平时', closed: '闭眼', down: '往下瞥', side: '斜眼看（往她左边）', sideR: '斜眼看（往她右边）', bored: '半睁着，懒得理',
  smirk: '笑一下', glare: '眯眼盯着', yawn: '打哈欠', hurt: '挨了一下', strain: '咬牙硬顶', grin: '呲牙（Q 版的眼）', shock: '惊讶（第一次变脸）',
};
const pages = <T,>(items: readonly T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, p) => items.slice(p * size, (p + 1) * size));
const moves = pages(Object.keys(notes) as HerPoseName[], 6).map((names, p): View => ({
  name: `总表 ${p + 1}`, grid: bodies,
  cells: names.flatMap((pose, i) => [180, 140].map((yaw, k): Cell => ({ label: pose, note: `${notes[pose]}${k ? '（侧前）' : ''}`, col: (i % 3) * 2 + k, row: Math.floor(i / 3), yaw, t: 0.4, keys: [{ t: 0, pose }] }))),
}));
const wingNotes: Record<WingName, string> = { rest: '模型原样（平时）', half: '半张', folded: '收拢贴背', full: '全张', wrap: '往前裹住自己', raised: '扬起来（扇的预备）', pushed: '往前扇到头', downed: '往下扇到头', swept: '往后掠', flare: '吓得炸开', droop: '耷拉' };
const wings = pages(Object.keys(wingNotes) as WingName[], 6).map((names, p): View => ({
  name: `翅膀 样子 ${p + 1}`, grid: bodies,
  cells: names.flatMap((pose, i) => [180, 30].map((yaw, k): Cell => ({ label: pose, note: `${wingNotes[pose]}${k ? '（斜后方）' : ''}`, col: (i % 3) * 2 + k, row: Math.floor(i / 3), yaw, t: 1.4, keys: [], wings: [{ t: 0, pose }] }))),
}));
const faces = pages(Object.keys(faceNotes) as HerFace[], 6).map((names, p): View => ({
  name: `表情 ${p + 1}`, grid: heads, cells: names.map((face, i): Cell => ({ label: face, note: faceNotes[face], col: i % 3, row: Math.floor(i / 3), yaw: 172, t: 0.4, keys: [], face })),
}));
const sheet = (name: string, grid: Grid, from: number, to: number, cell: (t: number, foot: V3) => Pick<Cell, 'keys' | 'yaw'> & Partial<Cell>): View => ({
  name: `连帧 ${name}`, grid,
  cells: Array.from({ length: 12 }, (_, i): Cell => { const t = from + ((to - from) * i) / 11, at = { col: i % 6, row: Math.floor(i / 6) }; return { label: `${Math.round(t * 60)} 帧`, note: '', ...at, t, ...cell(t, footOf(at, grid)) }; }),
});
/** 呲牙近看：片里硬切到脸上那个景别；再是方块手的几种拿法 */
const portrait: Grid = { cols: 1, across: 0.93, down: 0, middle: 1.53 }, trio: Grid = { cols: 3, across: 0.78, down: 0, middle: 1.53 };
const holdNotes: Record<keyof typeof cheekHolds, string> = { edge: '一条棱冲着嘴角', corner: '一个角冲着嘴角', flat: '平面贴着腮' };
const grinning = (pose: HerKey['pose']): Pick<Cell, 'yaw' | 't' | 'keys' | 'face' | 'row'> => ({ row: 0, yaw: 180, t: 0.4, keys: [{ t: 0, pose }], face: 'grin' });
const grins: readonly View[] = [
  { name: '呲牙近景', grid: portrait, cells: [{ label: 'grin', note: '', col: 0, ...grinning('cheeks') }] },
  { name: '呲牙 手的三种拿法', grid: trio, cells: (Object.keys(cheekHolds) as (keyof typeof cheekHolds)[]).map((hold, i) => ({ label: hold, note: holdNotes[hold], col: i, ...grinning(cheekPose([0, 0, -5], cheekHolds[hold])) })) },
];
/** 一串连帧：从 from 到 to 摊成 2 × 6 格 */
const strip = (name: string, keys: readonly HerKey[], from: number, to: number, o: Partial<Pick<Cell, 'yaw' | 'dummy' | 'wings'>> = {}) => sheet(name, bodies, from, to, () => ({ keys, yaw: 128, ...o }));
/** 小动作带着表情，近一点看 */
const acted = (name: string, { moves: keys, faces: looks }: { moves: readonly HerKey[]; faces: readonly HerFaceKey[] }, from: number, to: number, yaw = 166) => sheet(name, near, from, to, (t) => ({ keys, yaw, face: herFaceAt(looks)(t) }));
const seq = (...keys: [number, HerKey['pose'], HerKey['ease']?][]): HerKey[] => keys.map(([t, pose, ease]) => ({ t, pose, ease }));
/** 翅膀怎么动：身子的招式和翅膀的动作各排各的，扇到头都在 0.5 秒 */
const beats: readonly View[] = [
  strip('翅膀 猛扇推开', seq([0, 'free'], [0.36, 'pushWind', 'out'], [0.5, 'push', 'snap'], [0.72, 'push'], [1.1, 'free']), 0.1, 0.98, { yaw: 215, wings: wingBeat('push', 0.5) }),
  strip('翅膀 往下一扇起飞', seq([0, 'free'], [0.34, 'dropWind'], [0.62, 'dropWind'], [1, 'free']), 0.1, 0.98, { yaw: 35, wings: wingBeat('lift', 0.5) }),
  strip('翅膀 猛地撑开急停', seq([0, 'free'], [0.5, 'skid', 'snap'], [0.8, 'skid'], [1.2, 'free']), 0.1, 0.98, { yaw: 35, wings: wingBeat('brake', 0.5) }),
  strip('翅膀 连着扇', [], 0.1, 1.36, { yaw: 35, wings: wingFlaps(0.1, 1.2) }),
  strip('翅膀 吓得炸开再耷拉下来', seq([0, 'free'], [0.4, 'free'], [0.5, 'startle', 'snap'], [0.85, 'startle'], [1.3, 'free']), 0.3, 1.8, { yaw: 215, wings: [{ t: 0.85, pose: 'body' }, { t: 1.6, pose: 'droop' }] }),
  strip('翅膀 裹住自己再弹开', seq([0, 'free'], [0.3, 'wrapUp', 'out'], [0.7, 'wrapUp'], [0.86, 'spread', 'snap'], [1.2, 'spread']), 0.05, 1.15, { yaw: 215 }),
];
const gestures: Record<HerGestureName, string> = { dust: '掸肩', yawnDust: '打着哈欠掸袖子', brim: '整帽檐', nails: '看指甲', yawn: '打哈欠', hairFlip: '撩头发', doze: '打瞌睡', shrug: '摊手', grin: '呲牙，杖浮在身边' };
const spinning = (plane: 'side' | 'front') => { const f = twirl(0.2, 0.9, 2, plane); return seq([0, 'free'], [0.2, f, 'out'], [0.9, f], [1.2, 'free']); };
/** 天启长弓：每 5 帧一格，目标从她左前 45 度扫到右前 45 度；换家伙的逐帧看，目标在正前方不动 */
const bowGrid: Grid = { cols: 6, across: 2.4, down: 3.3, middle: 0.95 };
const volley = (name: string, yaw: number, from: number, to: number, sweep = 45) => sheet(name, bowGrid, from, to, (t, foot) => {
  const target = (x: number): V3 => { const a = ((yaw + sweep * (1 - ((x - 0.4) / 0.92) * 2)) * Math.PI) / 180; return [foot[0] - 8 * Math.sin(a), foot[1] + 8 * Math.cos(a), foot[2] + 1.1]; };
  const v = herVolley({ target, feet: foot, from: 0.4, to: 1.32, flashes: [0.4 + 5 / 60] });
  return { keys: v.moves, yaw, face: herFaceAt(v.faces)(t), smoke: v.puffs, releases: v.releases };
});
const bows: readonly View[] = [
  ...([['正面', 180], ['侧面', 270], ['斜后方', 296], ['斜后方 左手边', 64]] as const).map(([side, yaw]) => volley(`天启长弓 ${side}`, yaw, 0.4, 0.4 + 55 / 60)),
  volley('杖换弓 逐帧 1', 232, 0.1, 0.1 + 11 / 60, 0), volley('杖换弓 逐帧 2', 232, 0.3, 0.3 + 11 / 60, 0), volley('弓换回杖 逐帧', 232, 1.42, 1.42 + 11 / 60, 0),
];
export const views: readonly View[] = [
  ...moves, ...wings, ...beats, ...faces,
  strip('横抡', seq([0, 'free'], [0.22, 'sweepWind', 'out'], [0.3, 'sweepWind'], [0.42, 'sweepEnd', 'snap'], [0.6, 'sweepEnd'], [0.95, 'free']), 0.04, 0.7, { yaw: 200 }),
  strip('砸地', seq([0, 'free'], [0.25, 'slamWind', 'out'], [0.34, 'slamWind'], [0.46, 'slamEnd', 'snap'], [0.7, 'slamEnd'], [1.1, 'free']), 0.04, 0.74),
  strip('抡杖回身', spinStrike(0.55), 0.1, 0.78, { yaw: 200 }), strip('杖转圈 side', spinning('side'), 0.05, 1.1, { yaw: 215 }), strip('杖转圈 front', spinning('front'), 0.05, 1.1, { yaw: 180 }),
  ...(Object.keys(gestures) as HerGestureName[]).map((name) => acted(gestures[name], herGesture(name, 0), 0.04, gestureSec(name))),
  ...grins, ...bows,
  // 那一点慢慢往她左边挪，看杖尖跟不跟得上
  sheet('杖尖点住刀', near, 0.02, 1.4, (t, foot) => { const pin = herPin((x): V3 => [foot[0] - 1.05 + 0.3 * x, foot[1] - 0.75, foot[2] + 0.75], 0.3, 0.95); return { keys: pin.moves, yaw: 135, face: herFaceAt(pin.faces)(t) }; }),
];
