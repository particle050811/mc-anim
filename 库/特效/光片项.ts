// 光片项 `Glow`：GlowItem（命中火花状态.ts 的形状，光片.tsx 画）的类版本，每帧要造几百上千个的地方（火星、余烬、能量线）用它造，不用对象字面量：
// 渲染页的 V8 开着 DCHECK，同一处字面量的数字字段一会儿是整数一会儿是小数，样板对象迁移会撞上检查、页面崩（粒子物理.ts 的 ParticlePhysics 同理）。纯模块。
import type { V3 } from '../../engine/core/坐标.ts';
import type { GlowItem, Rgb } from './命中火花状态.ts';

export class Glow implements GlowItem {
  a: V3;
  b: V3 | undefined;
  w: number;
  color: Rgb;
  alpha: number;
  hot: number;
  shape: 'dot' | 'ring';
  bias: number;
  constructor(a: V3, b: V3 | undefined, w: number, color: Rgb, alpha: number, hot = 0, bias = 0, shape: 'dot' | 'ring' = 'dot') {
    this.a = a;
    this.b = b;
    this.w = w;
    this.color = color;
    this.alpha = alpha;
    this.hot = hot;
    this.shape = shape;
    this.bias = bias;
  }
}
