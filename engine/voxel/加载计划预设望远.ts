// 入口第二个 import（第一个是 加载计划预设.ts）：望远页面上改挑区段的两样照样做（同 engine/段/望远.ts 的 applyConfig），在地形视图求值之前
import { applyFinerLevel, markTeleView } from '../段/望远参数.ts';
import type { PlanPreset } from './加载计划预设.ts';

const tele = (globalThis as { __animPlanPreset?: PlanPreset }).__animPlanPreset?.tele;
if (tele) {
  markTeleView(tele);
  if (tele.fineLevel) applyFinerLevel();
}
