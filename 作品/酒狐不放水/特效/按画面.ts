// 按画面摆东西（纯函数）：斩线、星芒写成「在画面里斜多少度」「往画面右边挪几格」，按那一刻的机位换成场景里的方向，机位改了线照样横穿整个画面。机位由用的人传进来（shot.cam(t)），这里不引任何一段的镜头表。
import { type Cam, sightDir } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { vCross, vMad, vNorm, vScale } from '@库/特效/向量.ts';

type Eye = Pick<Cam, 'pos' | 'tgt'>;
/** 画面的三个方向：往里、往右、往上 */
export const viewOf = (cam: Eye): [forward: V3, right: V3, up: V3] => { const f = sightDir(cam), r = vNorm(vCross(f, [0, 0, 1])); return [f, r, vCross(r, f)]; };
/** 画面里斜 deg 度的方向（0 往右、90 往上），再往里斜 depth */
export const onScreen = (cam: Eye, deg: number, depth = 0): V3 => { const [f, r, u] = viewOf(cam), a = rad(deg); return vNorm(vMad(vMad(vScale(r, Math.cos(a)), u, Math.sin(a)), f, depth)); };
/** 从 at 往画面右边挪 right 格、往上挪 up 格 */
export const nudged = (cam: Eye, at: V3, right: number, up: number): V3 => { const [, r, u] = viewOf(cam); return vMad(vMad(at, r, right), u, up); };
