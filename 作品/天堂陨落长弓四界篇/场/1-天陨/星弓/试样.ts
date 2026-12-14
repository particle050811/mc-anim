// 核对侧的选择表，断星与当前正片使用同一套格面。
import { bowAt } from '../无尽动图.ts';
import { bowMaskAt } from '../长弓.tsx';
import { silverCells } from '../星银弓臂.ts';
import { classicCells,marrowCells,splitCells } from './像素弓臂.ts';

export const samples={
  '星银':silverCells,
  '原纹':()=>classicCells(bowAt(0),bowMaskAt(0)),
  '星髓':marrowCells,
  '断星':splitCells,
} as const;
