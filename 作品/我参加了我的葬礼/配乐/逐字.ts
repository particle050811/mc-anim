// 8 句歌词的逐字起唱时刻（秒，相对去杂音 wav 文件头），供歌词渐显/卡点动效使用。纯数据。
// 出处：第 1–8 句均经 Qwen3-ForcedAligner 在完整去杂音 wav 上实测对齐微调（Agent 2026-12-07 实测）。
import { sentences } from './网格.ts';

export const perChar: Readonly<Record<number, readonly number[]>> = {
  1: [0.12, 0.42, 0.80, 0.96, 1.12, 1.36, 1.60, 1.92],
  2: [2.44, 2.76, 2.92, 3.16, 3.28, 3.56, 3.68, 4.08],
  3: [4.64, 4.88, 5.20, 5.36, 5.44, 5.68, 6.00, 6.32],
  4: [6.60, 6.80, 7.19, 7.35, 7.51, 7.67, 8.08, 8.26, 8.48],
  5: [9.04, 9.36, 9.60, 9.72, 10.04, 10.24, 10.40, 10.56],
  6: [11.02, 11.27, 11.59, 11.75, 11.91, 12.02, 12.38, 12.55, 12.82],
  7: [13.40, 13.80, 14.04, 14.20, 14.44, 14.68, 14.84, 15.08],
  8: [15.44, 15.68, 15.76, 15.92, 16.24, 16.48, 16.80, 17.04, 17.36],
};

/** 核对用：每句字数与网格一致、时刻严格递增且落在 [起 - 0.05, 止] 内 */
export const perCharIssues = (): string[] => {
  const issues: string[] = [];
  for (const s of sentences) {
    const ts = perChar[s.序];
    const chars = [...s.text];
    if (!ts) {
      issues.push(`第 ${s.序} 句没有逐字时刻`);
      continue;
    }
    if (ts.length !== chars.length) {
      issues.push(`第 ${s.序} 句「${s.text}」有 ${chars.length} 字，逐字表给了 ${ts.length} 个`);
    }
    const openSec = s.leadIn ?? s.起;
    ts.forEach((t, i) => {
      if (i > 0 && t <= ts[i - 1]!) {
        issues.push(`第 ${s.序} 句第 ${i + 1} 字「${chars[i]}」(${t}) 不晚于前一字`);
      }
      if (t < openSec - 0.05 || t > s.止) {
        issues.push(`第 ${s.序} 句「${chars[i]}」(${t}) 超出 [${openSec}, ${s.止}]`);
      }
    });
  }
  return issues;
};
