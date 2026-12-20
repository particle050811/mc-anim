// Khronos PBR Neutral 色调映射（three 的 NeutralToneMapping，曝光 1）与 sRGB 编解码正本：
// 大气.ts、高度雾.ts、post/后期.tsx 共用同一套 GLSL 公式；李樱.tsx、李樱第一人称.tsx、拔刀剑.tsx 共用暗部预抬升公式。
// GLSL 片段按传入函数名生成，避免同一着色器同时拼入 大气.ts 和 高度雾.ts 片段时出现重定义。

/** three NeutralToneMapping（曝光 1）正向 GLSL 函数 */
export const neutralToneMapGlsl = (fnName: string) => /* glsl */ `
vec3 ${fnName}(vec3 color) {
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < 0.76) return color;
  float newPeak = 1.0 - 0.0576 / (peak - 0.52);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (0.15 * (peak - newPeak) + 1.0);
  return mix(color, vec3(newPeak), g);
}`;

/** 线性 → sRGB 编码 GLSL 函数（系数 0.41666 对齐 three 内置 LinearToSRGB） */
export const linearToSrgbGlsl = (fnName: string) => /* glsl */ `
vec3 ${fnName}(vec3 c) {
  return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}`;

/** sRGB → 线性解码 GLSL 函数 */
export const srgbToLinearGlsl = (fnName: string) => /* glsl */ `
vec3 ${fnName}(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}`;

/** 线性光强 → NeutralToneMapping（曝光 1）+ sRGB 画面值 GLSL 函数对 */
export const neutralDisplayGlsl = (fnName: string, neutralFnName: string) => /* glsl */ `
${neutralToneMapGlsl(neutralFnName)}
vec3 ${fnName}(vec3 L) {
  vec3 c = clamp(${neutralFnName}(max(L, vec3(0.0))), 0.0, 1.0);
  return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}`;

/** NeutralToneMapping 暗部预抬升：补偿最暗通道被减掉的镜面反射底色（x < 0.08 减 x − 6.25x²，否则减 0.04），让受光系数 1 的暗色面还原目标线性色 */
export const liftForNeutral = (rgb: readonly [number, number, number]): [number, number, number] => {
  const x = Math.min(rgb[0], rgb[1], rgb[2]);
  const lift = (x < 0.04 ? 0.4 * Math.sqrt(x) : x + 0.04) - x;
  return [rgb[0] + lift, rgb[1] + lift, rgb[2] + lift];
};
