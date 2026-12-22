// 核对用的地面和背景：真地形还没定，先用真方块铺平地、台坎和远山，机位、布光仍是各镜自己的。成片里这些换成地形，生物和小景组件不变。
import React from 'react';
import { smoothstep } from '@engine/core/数学.ts';
import { fbm, hash2, simplex2 } from '@engine/core/噪声.ts';
import { BlockPile, columnBlocks } from '../../生物/方块群.tsx';
import type { Ground } from '../../生物/血肉植被.tsx';

const rough = simplex2(12), patch = simplex2(33);
const fleshPick = (i: number, j: number, k: number) => {
  const n = fbm(patch, i, j + k * 2, 9, 3);
  return n > 0.24 ? 'biomancy:primal_flesh' : n > -0.18 ? 'biomancy:malignant_flesh' : hash2(i, j, k) > 0.5 ? 'biomancy:fibrous_flesh' : 'biomancy:porous_primal_flesh';
};

/** 对峙的平地：主角四周平，两侧和远处起坡，天边是肉山的黑影 */
export const standoffGround: Ground = (i, j) => {
  const far = smoothstep(31, 50, j) * 13 + smoothstep(9, 18, Math.abs(i)) * 2.4 * smoothstep(-2, 10, j);
  return Math.max(0, Math.round(far * (0.75 + 0.5 * fbm(rough, i, j, 13, 3))));
};
const standoffBlocks = columnBlocks([-34, -9, 34, 54], standoffGround, fleshPick, -2);
export const StandoffGround: React.FC = () => <BlockPile blocks={standoffBlocks} />;

/** 漫行的地：走的那条是平的，三米外起一道半路断开的台坎，远处缓坡接山 */
export const walkGround: Ground = (i, j) => {
  if (j < 2) return 0;
  const ledge = j >= 3 + Math.round(1.2 * rough(i / 7, 2)) && (i < 0 || i > 5) ? 1 : 0;
  const rise = smoothstep(11, 60, j) * 17 * (0.6 + 0.6 * fbm(rough, i, j, 26, 3));
  return Math.max(ledge, Math.round(rise + (j > 7 ? 1 : 0)));
};
const snowPick = (i: number, j: number, k: number, below: number) => (below === 0 ? 'minecraft:snow_block' : below < 3 ? (hash2(i, j, k) > 0.7 ? 'minecraft:snow_block' : 'minecraft:dirt') : 'minecraft:stone');
const walkSnow = columnBlocks([-26, -3, 34, 62], walkGround, snowPick, -2);
/** 侵蚀：远近大半是肉，剩几块雪 */
const walkRot = columnBlocks([-26, -3, 34, 62], walkGround, (i, j, k, below) => (below === 0 && fbm(patch, i + 50, j, 6, 2) > 0.36 ? 'minecraft:snow_block' : fleshPick(i, j, k)), -2);
const walkFlesh = columnBlocks([-26, -3, 34, 62], walkGround, fleshPick, -2);
export const WalkGround: React.FC<{ kind: 'snow' | 'rot' | 'flesh' }> = ({ kind }) => <BlockPile blocks={kind === 'snow' ? walkSnow : kind === 'rot' ? walkRot : walkFlesh} />;
