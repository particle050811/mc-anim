// 一座山绕轴一圈的外表面：每 5 度、每 4 米高量一次离轴多远，写成纯模块，给插在山面上的东西（冰锥、触手、裂纹）定位（anim world flank）。
// 每一格取附近二十条射线的中位数：山面上一两格宽的孔洞不会把点吸进山肚子里，凸出来的单格也不会把点顶到半空。
import type { BlockSource } from './源.ts';

export const angleStep = 5, layerStep = 4;
const reach = 75;
/** 一列里属于山的方块少于这么多格，算山外地上的薄薄一层，不算山 */
const thick = 10;

export type FlankSpot = { axis: readonly [number, number]; base: number; tall: number };

/** 返回 radii[层][角]，米；角从场景 +x 起逆时针，层从 base 往上。整层都没有的格子取上下最近的一层 */
export const flankTable = (isBody: (state: string) => boolean, source: Pick<BlockSource, '列'>, origin: readonly [number, number, number], { axis, base, tall }: FlankSpot): number[][] => {
  const width = reach * 2 + 1, x0 = Math.floor(axis[0]) - reach, y0 = Math.floor(axis[1]) - reach, height = tall + layerStep;
  const body = new Uint8Array(width * width * height);
  for (let j = 0; j < width; j++)
    for (let i = 0; i < width; i++) {
      const spans = (source.列(x0 + i + origin[0], origin[2] - 1 - (y0 + j))?.segment ?? []).filter((s) => s.state !== null && isBody(s.state));
      if (spans.reduce((sum, s) => sum + s.topY - s.bottom + 1, 0) < thick) continue;
      for (const s of spans)
        for (let y = Math.max(s.bottom - origin[1] - base + 2, 0); y <= Math.min(s.topY - origin[1] - base + 2, height - 1); y++) body[(y * width + j) * width + i] = 1;
    }
  // body 的第 0 层比 base 低 2 米，这样每层的四条射线正好在它上下
  const ray = (deg: number, level: number) => {
    const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
    for (let d = reach - 1; d > 0; d -= 0.25) if (body[(level * width + Math.floor(axis[1] + s * d) - y0) * width + Math.floor(axis[0] + c * d) - x0]) return d;
    return 0;
  };
  const layers = Math.floor(tall / layerStep) + 1, angles = 360 / angleStep;
  const radii = Array.from({ length: layers }, (_, k) =>
    Array.from({ length: angles }, (_, a) => {
      const hits = [-2, -1, 0, 1, 2].flatMap((off) => [0, 1, 2, 3].map((up) => ray(a * angleStep + off, Math.min(k * layerStep + up, height - 1)))).sort((p, q) => p - q);
      return hits[hits.length >> 1]!;
    }),
  );
  // 山面上的洞口（几格到十来格宽）里头还是会量到山肚子里：比四周浅太多的，换成四周的中位数，当洞口上蒙着一层皮
  const skin = radii.map((row, k) =>
    row.map((r, a) => {
      const around = [-2, -1, 0, 1, 2].flatMap((up) => [-3, -2, -1, 0, 1, 2, 3].map((side) => radii[k + up]?.[(a + side + angles) % angles] ?? 0)).filter(Boolean).sort((p, q) => p - q);
      const usual = around[around.length >> 1] ?? 0;
      return r && r < usual * 0.62 ? usual : r;
    }),
  );
  return skin.map((row, k) =>
    row.map((r, a) => {
      for (let off = 0; !r && off < layers; off++) r = skin[k - off]?.[a] || skin[k + off]?.[a] || 0;
      return r;
    }),
  );
};

export const flankModule = (command: string, spot: FlankSpot, radii: readonly number[][]) => `// 由 ${command} 生成，不手改。读法见 山面.ts。
export const flankAxis = [${spot.axis.join(', ')}] as const, flankBase = ${spot.base};
/** 一行一层，从 flankBase 起每 ${layerStep} 米；每两位三十六进制是一个角上的半径（单位 0.25 米），从场景 +x 起逆时针每 ${angleStep} 度一个 */
export const flankLayerM = ${layerStep};
export const flankRows: readonly string[] = [
${radii.map((row) => `  '${row.map((r) => Math.round(r * 4).toString(36).padStart(2, '0')).join('')}',`).join('\n')}
];
`;
