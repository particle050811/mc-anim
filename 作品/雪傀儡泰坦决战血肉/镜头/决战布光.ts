// 决战和埋葬各镜（S17～S24）的共用布光：深蓝的夜，漫天暴雪，泰坦一侧冷白，巨山一侧暗红里透品红。
// 风一直往画面右边（巨山那边）刮，是泰坦带来的风。
import { mixLook, stormNight, type DeepPartial, type Look } from '../手书/布光.ts';
import { accent } from '../手书/卡点.ts';

/** clear：主体离镜头多远，风雪在它前面让开；density 1 左右三十米外只剩轮廓 */
export const battleLook = (film: number, clear: number, change: DeepPartial<Look> = {}, density = 0.95): Look =>
  mixLook(
    mixLook(stormNight, {
      sun: { dir: [-0.7, -0.45, 0.55], color: '#dcebff', strength: 1.15 },
      shade: { up: '#4a6fd0', down: '#3a3f86', strength: 0.42 },
      kick: { dir: [0.9, 0.1, 0.15], color: '#ff2a58', strength: 0.55 },
      fog: { color: '#2c4a86', near: 40, far: 460 },
      // 逐拍一阵风：重音上雪更密
      storm: { density: density * (1 + 0.16 * accent(film)), clear, wind: 34, fall: 12, strength: 0.62, color: '#8fb4f5' },
      focus: { dist: clear, depth: clear * 0.8, blur: 5 },
      ink: { width: 6.5, fadeFrom: 80, fadeTo: 420 },
      grade: { exposure: 1.08, contrast: 1.22, vignette: 0.66 },
    }),
    change,
  );
