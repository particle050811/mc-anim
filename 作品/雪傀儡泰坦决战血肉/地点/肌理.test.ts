// 肌束的走向：换了地形包、挪了胸口和孔洞以后跑它，看皮还包不包得住山、绕一圈接不接得上。
import { expect, test } from 'vitest';
import { bodyTall, chest, clearOf, eyes, flow, maws, mountainRadius, skinBase, strandAt, strandSpan, vents } from './肌理.ts';
import { terrainRadius } from './山面.ts';

const heights = Array.from({ length: 40 }, (_, k) => k * 4).filter((h) => h < bodyTall), turns = Array.from({ length: 72 }, (_, k) => k * 5);

test('底子处处不比地形矮，地形的麻点不会从肌束缝里戳出来', () => {
  for (const h of heights) for (const a of turns) expect(skinBase(a, h)).toBeGreaterThanOrEqual(terrainRadius(a, h));
});
test('外皮只往外鼓，最多五米', () => {
  for (const h of heights) for (const a of turns) {
    const out = mountainRadius(a, h) - skinBase(a, h);
    expect(out).toBeGreaterThanOrEqual(0);
    expect(out).toBeLessThan(5.5);
  }
});
test('绕山一圈，头尾接得上', () => {
  for (const h of heights) expect(flow(360, h) - flow(0, h)).toBeCloseTo(Math.PI * 2 * 34, 6);
});
test('每一点都在它那束肌肉的两条边之间', () => {
  for (const h of heights) for (const a of turns) {
    const { i, s } = strandAt(a, h), { from, to } = strandSpan(i);
    expect(Math.abs(s)).toBeLessThanOrEqual(1);
    expect(to).toBeGreaterThan(from);
  }
});
test('孔洞、小嘴、小眼睛都不在胸口里，互相也不叠', () => {
  const spots = [...vents, ...maws, ...eyes];
  const apart = (a: { turn: number; height: number }, b: { turn: number; height: number }) => Math.hypot(((((a.turn - b.turn + 540) % 360) - 180) * Math.PI * skinBase(a.turn, a.height)) / 180, a.height - b.height);
  spots.forEach((a, i) => {
    expect(apart(a, chest)).toBeGreaterThan(a.size + chest.wide);
    for (const b of spots.slice(i + 1)) expect(apart(a, b)).toBeGreaterThan(a.size + b.size);
    expect(clearOf(a.turn, a.height)).toBe(0);
  });
});
