// 每帧现造的小东西用这里的类造，不写对象字面量：流光带 `Band`、动态光 `Lamp`；光片用库里的 Glow（库/特效/光片项.ts）。纯模块。
// 坑：渲染用的浏览器开着 V8 的 DCHECK，同一处字面量里数字字段一会儿整数一会儿小数，它的样板对象迁移时会撞上检查，页面当场崩（抽刀那段连着出图，出到第 37 张必崩过）。类没有样板对象。
import type { V3 } from '@engine/core/坐标.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import type { Ribbon, RibbonLook } from './流光项.ts';
import type { Hue } from './颜色.ts';

export class Band implements Ribbon {
  readonly path: readonly V3[];
  readonly width: number | readonly number[];
  readonly look: RibbonLook;
  readonly core: Rgb;
  readonly body: Rgb;
  readonly edge: Rgb;
  readonly alpha: number;
  readonly seed: number;
  readonly glow: number;
  readonly flow: number | undefined;
  readonly lift: number | undefined;
  constructor(path: readonly V3[], width: number | readonly number[], look: RibbonLook, hue: Hue, alpha: number, seed: number, glow = 1, flow?: number, lift?: number) {
    this.path = path;
    this.width = width;
    this.look = look;
    this.core = hue.core;
    this.body = hue.body;
    this.edge = hue.edge;
    this.alpha = alpha;
    this.seed = seed;
    this.glow = glow;
    this.flow = flow;
    this.lift = lift;
  }
}

export class Lamp implements FxLight {
  readonly at: V3;
  readonly color: string;
  readonly intensity: number;
  readonly distance: number;
  constructor(at: V3, color: string, intensity: number, distance: number) {
    this.at = at;
    this.color = color;
    this.intensity = intensity;
    this.distance = distance;
  }
}
