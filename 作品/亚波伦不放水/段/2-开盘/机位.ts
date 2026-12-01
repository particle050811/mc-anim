// 第 2 幕 偷袭的镜头表（纯模块）：画面.tsx 照它摆镜头，地形视图.ts 拿它给加载计划，两边同一份。
import type { Cam } from '@engine/core/机位.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/model/parts.tsx';
import { altar } from '../../场/1-台地/布局.ts';
import { pickShot, followShot, type Shot } from '../../场/1-台地/台地机位.ts';
import { firstDir, secondDir, hoverFirst, hoverSecond, beats, localGroundHeight } from '../../场/1-台地/开盘时刻.ts';
import { toWorldSec } from '../../场/1-台地/开盘拍.ts';
import { yaBoLunPos, stevePos, actStart } from '../../场/1-台地/编排-开盘.ts';
import { orbitBeat, orbitRig } from '../../场/1-台地/绕拍.ts';
import seg from './段.ts';

const addVec = (a: readonly number[], b: readonly number[], k = 1): V3 => [a[0]! + b[0]! * k, a[1]! + b[1]! * k, a[2]! + b[2]! * k];
const lerpVec = (a: readonly number[], b: readonly number[], k: number): V3 => [lerp(a[0]!, b[0]!, k), lerp(a[1]!, b[1]!, k), lerp(a[2]!, b[2]!, k)];
const unit = (v: readonly number[]): V3 => {
  const n = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
  return [v[0]! / n, v[1]! / n, v[2]! / n];
};
/** 段内片秒 → 编排的钟（世界秒） */
const clock = (s: number) => actStart + toWorldSec(s);
const steveChest = (t: number) => addVec(stevePos(t), [0, 0, 1.0]);
const yaBoLunChest = (t: number) => addVec(yaBoLunPos(t), [0, 0, 1.1]);

/** 镜头从片秒 起 到 止，跟拍；摆(镜内片秒, 进度) */
const follow = (name: string, startSec: number, endSec: number, cameraPath: (s: number, k: number) => Cam, stepSec = 0.05): Shot => ({ name: name, start: startSec, cameraRig: followShot(endSec - startSec, (s, k) => cameraPath(startSec + s, k), stepSec) });

// 切点（片秒）：首冲→瞬移后回身→拉升绕拍，末镜直接接齐放。
const cuts = [0, beats.移, orbitBeat.start, orbitBeat.end] as const;
// 用户 12-01「感觉人物就像平移一样」：原来 2-01、2-02 两人都只占画面高 6～10%，身上的动作看不见；两镜都改成贴着她拍、他在远处。
// 机位只做匀速推或不动（她起飞 0.1 秒到 55 格/秒，镜头硬跟会超动作体检的机位加速度、朝向加速度）
/** 2-01 机位：悬一往后（他冲来的反方向）4.5 格、往她左手边 2 格、高过她胸口 0.6 格，越过她看他；看向祭坛和悬一中间，20 mm 把三处都框进来 */
const hoverFirstChest = addVec(addVec(altar, hoverFirst), [0, 0, 1.1]);
const towardSteve: V3 = [-firstDir[0], -firstDir[1], 0];
const herLeft: V3 = [-towardSteve[1], towardSteve[0], 0];
const firstCam = addVec(addVec(addVec(hoverFirstChest, towardSteve, -4.5), herLeft, 2), [0, 0, 0.6]);
const firstLook = (() => {
  const bearing = (p: readonly number[]) => unit([p[0]! - firstCam[0], p[1]! - firstCam[1], 0]);
  return unit(lerpVec(bearing(addVec(altar, [0, 0, 3.6])), bearing(hoverFirstChest), 0.5));
})();
/** 2-02 机位：悬二往东北（他二冲来的反方向）5 格推到 4.5 格、往西北 3 格、高 2 格；看向悬二和她的中点、再往他滑停的地方偏三成 */
const hoverSecondChest = addVec(addVec(altar, hoverSecond), [0, 0, 1.1]);
const secondSide: V3 = [-secondDir[1], secondDir[0], 0];
const steveStop = steveChest(clock(beats.lookBack[0]));
const shotTable: Shot[] = [
  // 2-01 她左后方、越过她看他（同 1-04 一侧），镜头不动、往前推 0.4 格：她从左边祭坛一蹬飞出来，越飞越近、刹在画面右边（占画高近四成）；
  // 他在中间远处蹲下、挥剑冲过来，她冒烟一缩没了
  follow('2-01', cuts[0], cuts[1], (s) => {
    const pos = addVec(firstCam, firstLook, (0.4 * s) / cuts[1]);
    return { pos, tgt: addVec(pos, [firstLook[0] * 5, firstLook[1] * 5, -0.2]), lens: 20 };
  }),
  // 2-02 她东北边偏西北、略高（24 mm）：她从烟里冒出来带着冲势往东南一滑、刹住、冲过一点再飘回来转向他，往下一沉，在画面左边占画高三四成；
  // 他从她身后擦过去，滑停在远处横着打转、回头，在画面右边（和 2-03 开头他从右边冲进来接得上）
  follow('2-02', cuts[1], cuts[2], (s, k) => {
    const t = clock(s);
    const pos = addVec(addVec(addVec(hoverSecondChest, [secondDir[0], secondDir[1], 0], lerp(5, 4.5, smoothstep01(k))), secondSide, 3), [0, 0, 0.9]);
    pos[2] = Math.max(pos[2], altar[2] + localGroundHeight(pos[0] - altar[0], pos[1] - altar[1]) + 1.1);
    return { pos, tgt: lerpVec(lerpVec(hoverSecondChest, yaBoLunChest(t), 0.5), steveStop, 0.3), lens: 24 };
  }),
  // 2-03 绕着她转 180 度（绕拍.ts）：她往上一拉，他冲过来从她脚底下过去（这一下起慢放），她一甩身对着他、伸杖、杖尖张盘、拉升到祭坛上空，
  // 镜头在世界里从她右后方逆时针绕到她左前方，四件事同时在这一镜里
  follow('2-03', cuts[2], cuts[3], (s) => orbitRig(s)),
];
/** 给测试查机位不入地、不穿基座（钟：片秒） */
export const actTwoShotTable = shotTable;
/** 段内第 sec 秒（片秒）的镜头 */
export const actTwoShotAt = (sec: number) => pickShot(shotTable, sec, seg.sec);
