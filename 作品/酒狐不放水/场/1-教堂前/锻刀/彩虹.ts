// 彩虹的颜色：0 紫、1 红。着色器里用 spectrumGlsl，光片和灯用 spectrum，是同一条曲线。
import { clamp01, smoothstep } from '@engine/core/数学.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';

export const spectrumGlsl = /* glsl */ `vec3 spectrum(float x){ return clamp(vec3(1.5-abs(4.*x-3.2),1.5-abs(4.*x-2.05),1.5-abs(4.*x-.95)),0.,1.)+vec3(.35,0.,.55)*(1.-smoothstep(0.,.16,x)); }`;
export const spectrum = (x: number, gain = 1): Rgb => {
  const violet = 1 - smoothstep(0, 0.16, x), peak = (at: number) => clamp01(1.5 - Math.abs(4 * x - at));
  return [(peak(3.2) + 0.35 * violet) * gain, peak(2.05) * gain, (peak(0.95) + 0.55 * violet) * gain];
};
