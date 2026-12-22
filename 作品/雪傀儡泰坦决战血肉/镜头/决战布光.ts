// 决战和埋葬各镜（S17～S24）的共用布光：深蓝的夜，漫天暴雪，泰坦一侧冷白，巨山一侧暗红里透品红。
// 泰坦始终是干净的白：品红只当它背着镜头那侧的一道边和巨山自己身上的颜色，不许染到正面（用户 12-07 嫌泰坦身上杂东西难看）。
// 风一直往画面右边（巨山那边）刮，是泰坦带来的风。
import { clamp } from '@engine/core/数学.ts';
import { mountainHeave } from '../地点/巨山.ts';
import { mixLook, stormNight, type DeepPartial, type Look } from '../手书/布光.ts';
import { accent } from '../手书/卡点.ts';

/** clear：主体离镜头多远，风雪在它前面让开；density 1 左右三十米外只剩轮廓 */
export const battleLook = (film: number, clear: number, change: DeepPartial<Look> = {}, density = 0.95): Look =>
  mixLook(
    mixLook(stormNight, {
      sun: { dir: [-0.42, -0.72, 0.5], color: '#e4efff', strength: 1.15 },
      shade: { up: '#5a80dc', down: '#34408c', strength: 0.4 },
      kick: { dir: [0.75, 0.6, 0.1], color: '#ff2a58', strength: 0.3 },
      sky: { top: '#060c22', horizon: '#22407c', bottom: '#101a3a', strength: 0.8 },
      fog: { color: '#1c356c', near: 40, far: 460 },
      // 逐拍一阵风：重音上雪更密
      storm: { density: density * (1 + 0.16 * accent(film)), clear, wind: 34, fall: 12, strength: 0.38, color: '#6f9df4' },
      // 不开景深：风雪在合成里跟着背景一起虚，雪粒会糊
      focus: { dist: clear, depth: clear * 0.8, blur: 0 },
      // 越远的镜头摆得越大：大全景里 4 米只有画宽的 1%，看不出在动
      heave: mountainHeave('battle', film, clamp(clear * 0.045, 3, 11)),
      ink: { width: 6.5, fadeFrom: 80, fadeTo: 420 },
      grade: { exposure: 1.08, contrast: 1.22, vignette: 0.66 },
    }),
    change,
  );
