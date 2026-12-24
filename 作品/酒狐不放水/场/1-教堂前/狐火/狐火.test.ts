// 狐火跑单：账对得上、叼一样料长一条尾巴、同一帧画两次一样、末帧和下一段接得上、音效都在两段以内。
// vitest 里没有画布，用一块只记账的假画布：每一笔画了什么记下来，两次记的一字不差就算一样。
import { beforeAll, describe, expect, it } from 'vitest';
import { barAt as b } from '../../../配乐/雨爱.ts';
import { price as tablePrice } from '../合成/转化桌.ts';
import { shotAt } from '../全场.ts';
import { toBrace } from '../戏/交接.ts';
import { beat, biteAt, compass, cue, loot } from './共用.ts';
import { balance, paintGather, savings, settledTails } from './合成景.ts';
import { sheetOf, type C2 } from './像素.ts';
import { foxSounds } from './声音.ts';
import { rigAt } from './舞台.tsx';
import { paintForge } from './锻造景.ts';

let log: string[] = [];
const fakeContext = (canvas: { width: number; height: number }): C2 => new Proxy({} as Record<string, unknown>, {
  get: (own, name: string) => {
    if (name === 'canvas') return canvas;
    if (name in own) return own[name];
    if (name === 'getImageData' || name === 'createImageData') return (...a: number[]) => { const [w, h] = a.slice(-2) as [number, number]; return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; };
    if (name.startsWith('create')) return () => ({ addColorStop: (at: number, c: string) => log.push(`stop ${at} ${c}`) });
    return (...a: unknown[]) => { log.push(`${name} ${a.map((v) => (typeof v === 'object' ? 'o' : String(v))).join(' ')}`); };
  },
  set: (own, name: string, v) => { own[name] = v; log.push(`${name}=${typeof v === 'object' ? 'o' : v}`); return true; },
}) as unknown as C2;
beforeAll(() => { (globalThis as { document?: unknown }).document = { createElement: () => { const c = { width: 0, height: 0 } as { width: number; height: number; getContext?: () => C2 }, g = fakeContext(c); c.getContext = () => g; return c; } }; });
const strokes = (t: number) => { log = []; (t < cue.forge ? paintGather : paintForge)(sheetOf(), sheetOf(), t); return log.join('\n'); };

describe('狐火跑单', () => {
  it('账：叼第一口之前是存款，八样叼完是欠的数，一路只减不增', () => {
    expect(balance(cue.press)).toBe(3_862_917_453);
    expect(balance(cue.curl)).toBe(-21_499_587_935);
    expect(savings - 44 * loot.reduce((sum, m) => sum + tablePrice[m.id as keyof typeof tablePrice], 0)).toBe(-21_499_587_935);
    for (let i = 1; i < 300; i++) expect(balance(cue.hunt + (i * (cue.curl - cue.hunt)) / 300)).toBeLessThanOrEqual(balance(cue.hunt + ((i - 1) * (cue.curl - cue.hunt)) / 300));
  });
  it('八样料：一拍一样，叼一样长一条尾巴，尾巴尖就是那样料的颜色', () => {
    expect([...loot].map((m) => m.id).sort()).toEqual([...compass].map((m) => m.id).sort());
    loot.forEach((m, i) => { if (i) expect(biteAt(i) - biteAt(i - 1)).toBeCloseTo(beat, 6); if (i > 6) return; expect(settledTails(biteAt(i))).toHaveLength(i); const grown = settledTails(biteAt(i) + 0.6 * beat); expect(grown).toHaveLength(i + 1); expect(grown.at(-1)!.tip).toBe(m.color); });
    expect(biteAt(7)).toBeCloseTo(cue.unfurl, 6);
  });
  it('同一帧画两次，一笔都不差', () => { for (const t of [cue.star + 0.3, biteAt(2), biteAt(5) + 0.1, cue.unfurl + 0.2, cue.catalyst, b(25, 2.3), b(27, 2.2), b(28, 0.9), cue.run + 0.2, cue.crumble + 0.1]) { strokes(t); const first = strokes(t); expect(first.length).toBeGreaterThan(1000); expect(strokes(t)).toBe(first); } });
  it('末帧的机位就是下一段头一帧接着的那个', () => {
    const end = rigAt(b(31) - 1e-6), next = shotAt(b(31) - 0.004).cam(toBrace.t);
    for (const k of ['pos', 'tgt'] as const) end[k].forEach((v, i) => expect(v).toBeCloseTo(next[k][i]!, 1));
    expect(end.lens).toBeCloseTo(next.lens, 1);
  });
  it('音效都落在两段以内，不带第二份配乐', () => { for (const s of foxSounds) { const at = (s.在 as { sec: number }).sec; expect(at).toBeGreaterThanOrEqual(b(20)); expect(at).toBeLessThan(b(31)); expect(s.asset.startsWith('配乐/')).toBe(false); } });
});
