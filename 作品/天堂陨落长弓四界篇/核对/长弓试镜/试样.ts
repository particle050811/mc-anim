// 核对侧的选择表，星银与当前成片使用同一套格面。
import { bowAt,bowMaskAt } from '../../场/1-天陨/长弓.tsx';
import { silverCells } from '../../场/1-天陨/星银弓臂.ts';
import { classicCells,marrowCells,splitCells } from '../../场/1-天陨/星弓/像素弓臂.ts';

export const samples={
  '星银':silverCells,
  '原纹':()=>classicCells(bowAt(0),bowMaskAt(0)),
  '星髓':marrowCells,
  '断星':splitCells,
} as const;
