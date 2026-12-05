// 古城借刀画面上的字：开箱时弹出的原版箱子界面（库/界面/箱子界面.tsx）、古卷说明（同 6-战利品古卷出发）与各段 Jade 血量框的显隐开关。
// #210 开到的是效率古卷（不是他要的），#240 是保护古卷。箱子里别的东西照原版古城的战利品表挑了几样（骨头、煤炭、回响碎片、蜡烛、附魔之瓶）。
import { chatColors, type TooltipLine } from '@库/界面/基础.tsx';
import type { Stack } from '@库/界面/箱子界面.tsx';
import { win } from './动作/关键帧.ts';
import { smoothstep01 } from '@engine/core/数学.ts';
import { spots } from './地点.ts';
import { storyAt, type SegKey } from './时钟.ts';
import { times as t01 } from './戏/01-古城无声.ts';
import { times as t11 } from './戏/11-趁乱取卷.ts';
import type { BlockPos } from './戏/类型.ts';

const slots = (fill: Record<number, Stack>): (Stack | null)[] => Array.from({ length: 27 }, (_, i) => fill[i] ?? null);
const tomeTip = (enchant: string): TooltipLine[] => [{ text: '古卷', color: chatColors.yellow }, { text: enchant, color: chatColors.gray }];

/** take：拿走古卷的那一刻（故事秒，不给 = 窗口收起前一直在格子里）：格子空掉、说明框 0.2 秒收回去 */
/** calloutSec：说明框（引线、字）展开用几秒，默认 0.8；6-古城无声 提示只开 0.7 秒（用户 12-05 压站桩），给 0.35 */
type ChestUiDef = { block: BlockPos; tomeSlot: number; items: (Stack | null)[]; callout: TooltipLine[]; anchorX: number; uiIn: number; hover: number; uiOut: number; take?: number; calloutSec?: number };
const defs: ChestUiDef[] = [
  {
    block: spots.barracks.chest,
    tomeSlot: 13,
    items: slots({ 2: { item: '骨头', count: 3 }, 6: { item: '煤炭', count: 5 }, 13: { item: '古卷' }, 19: { item: '回响碎片' }, 24: { item: '蜡烛', count: 2 } }),
    callout: tomeTip('+I 效率（最高为VI）'),
    anchorX: 0.32,
    uiIn: storyAt('6-古城无声', t01.uiIn),
    hover: storyAt('6-古城无声', t01.hoverTome),
    uiOut: storyAt('6-古城无声', t01.uiOut),
    calloutSec: 0.35,
  },
  {
    block: spots.tomeChest.chest,
    tomeSlot: 11,
    items: slots({ 3: { item: '骨头', count: 2 }, 7: { item: '回响碎片' }, 11: { item: '古卷' }, 16: { item: '蜡烛', count: 3 }, 22: { item: '煤炭', count: 4 } }),
    callout: tomeTip('+I 保护（最高为V）'),
    anchorX: 0.7, // 「开」镜头里箱子在他左边：窗口往左让开他的脸
    uiIn: storyAt('7-趁乱取卷', t11.uiIn),
    hover: storyAt('7-趁乱取卷', t11.hoverTome),
    uiOut: storyAt('7-趁乱取卷', t11.uiOut),
    // 他从格子里拿出古卷那一刻格子就空了（原来窗口收起前 0.25 秒格子里、手里各一卷，看片丙三看 轻3）
    take: storyAt('7-趁乱取卷', t11.take),
  },
];

/** 故事秒 t 弹着的箱子界面（没有就是 undefined） */
export const chestUiAt = (t: number) => {
  const d = defs.find((x) => t >= x.uiIn - 0.01 && t <= x.uiOut + 0.2);
  if (!d) return undefined;
  const visibility = Math.min(smoothstep01(win(t, d.uiIn, d.uiIn + 0.15)), 1 - smoothstep01(win(t, d.uiOut, d.uiOut + 0.15)));
  const taken = d.take !== undefined && t >= d.take - 1e-4; // 与 11-趁乱取卷 handL 统一取 >= take - 1e-4，消除 lf=159 浮点边界双卷交错
  const retract = d.take === undefined ? 0 : win(t, d.take, d.take + 0.2);
  const calloutProgress = win(t, d.hover + 0.1, d.hover + 0.1 + (d.calloutSec ?? 0.8)) * (1 - retract);
  return { ...d, items: taken ? d.items.map((x, i) => (i === d.tomeSlot ? null : x)) : d.items, visibility, hovered: t >= d.hover ? d.tomeSlot : undefined, calloutProgress };
};

// 用户 12-04 定（5928 帧 7-交手，随后在方案审批第 9 项批准 7-借刀 48473/50000 一并隐藏）：监守者总血量数字看着突兀且易引来算术挑刺，不再显示。
// JadeTooltip 仅显示实体名、当前/总血量与模组名，没有独立图形进度条，故整框连引线一并关闭，伤害数字照常保留。
// 旧段 6-斩娜迦（2500/2500 → 0/2500）按用户决定保留不动。
const JADE_HIDDEN_SEGS: ReadonlySet<SegKey> = new Set(['7-交手', '7-借刀']);
export const showJadeHud = (key: SegKey): boolean => !JADE_HIDDEN_SEGS.has(key);
