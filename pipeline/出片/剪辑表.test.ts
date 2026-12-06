// 剪辑表（出片/剪辑表.ts）：读表、展开逐截、秒↔帧↔样本、声音截接淡、字幕和时间轴搬到成片
import { describe, expect, it } from 'vitest';
import type { SubtitleScreen } from '../合成/字幕.ts';
import { cutTableTsv, expandCutList, frameToSample, mixCutSound, mixMusicBed, parseCutList, parseCutMusic, remapScreens, remapTimeline, secToFrame, type CutSegInfo } from './剪辑表.ts';
import type { TimelineAudio, TimelineBody } from './时间轴.ts';

// 三段连着：甲 2 秒、乙 3 秒、丙 1 秒（60 帧）
const segs: CutSegInfo[] = [
  { key: '1-甲', serial: '1-01', frameCount: 120, workStartFrame: 0 },
  { key: '1-乙', serial: '1-02', frameCount: 180, workStartFrame: 120 },
  { key: '1-丙', serial: '1-03', frameCount: 60, workStartFrame: 300 },
];
const segMap = new Map(segs.map((s) => [s.key, s]));
const expand = (toml: string) => expandCutList(parseCutList(toml), segs, 60);

describe('剪辑表：读表', () => {
  it('片段数组里的段、到、起、止、定格、声淡、画淡、注、黑场都认；[[片段]] 写法一样', () => {
    const a = parseCutList('"片段" = [\n  { "段" = "1-乙", "起" = 0.5, "止" = 1.5, "注" = "高光" },\n  { "黑场" = 0.1 },\n  { "段" = "1-甲", "到" = "1-丙", "止" = 0.5, "定格" = 1, "声淡出" = 0.2 },\n]');
    expect(a).toEqual([
      { kind: 'segment', segment: '1-乙', until: null, startSec: 0.5, endSec: 1.5, freezeSec: null, fadeInSec: null, fadeOutSec: null, pictureFadeInSec: null, pictureFadeOutSec: null, note: '高光' },
      { kind: 'black', sec: 0.1, note: null },
      { kind: 'segment', segment: '1-甲', until: '1-丙', startSec: null, endSec: 0.5, freezeSec: 1, fadeInSec: null, fadeOutSec: 0.2, pictureFadeInSec: null, pictureFadeOutSec: null, note: null },
    ]);
    expect(parseCutList('"片段" = [ { "段" = "1-甲", "画淡入" = 0.5, "画淡出" = 0.25 } ]')[0]).toMatchObject({ pictureFadeInSec: 0.5, pictureFadeOutSec: 0.25 });
    expect(parseCutList('[["片段"]]\n"段" = "1-甲"\n[["片段"]]\n"黑场" = 0.05\n')).toHaveLength(2);
  });

  it('写错键、缺段、负数、黑场 0、不是 TOML 都报错，不悄悄忽略', () => {
    expect(() => parseCutList('"片段" = [ { "段" = "1-甲", "至" = 1 } ]')).toThrow(/不认识「至」/);
    expect(() => parseCutList('"片段" = [ { "起" = 1 } ]')).toThrow(/要写 段/);
    expect(() => parseCutList('"片段" = [ { "段" = "1-甲", "起" = -1 } ]')).toThrow(/负数/);
    expect(() => parseCutList('"片段" = [ { "段" = "1-甲", "画淡出" = -0.1 } ]')).toThrow(/画淡出 不能是负数/);
    expect(() => parseCutList('"片段" = [ { "黑场" = 0.1, "画淡入" = 0.1 } ]')).toThrow(/黑场只写/);
    expect(() => parseCutList('"片段" = [ { "黑场" = 0 } ]')).toThrow(/大于 0/);
    expect(() => parseCutList('"片段" = [ { "黑场" = 0.1, "段" = "1-甲" } ]')).toThrow(/黑场只写/);
    expect(() => parseCutList('"段落" = []')).toThrow(/顶层只认/);
    expect(() => parseCutList('片段 = [')).toThrow(/不是合法的 TOML/);
  });
});

describe('剪辑表：秒、帧、样本', () => {
  it('秒对到最近的一帧，60 帧一帧 800 个样本', () => {
    expect(secToFrame(2.1, 60)).toBe(126);
    expect(secToFrame(0.1, 60)).toBe(6);
    expect(secToFrame(0.034, 60)).toBe(2);
    expect(secToFrame(2.2333, 60)).toBe(134);
    expect(frameToSample(126, 60)).toBe(100800);
    expect(frameToSample(1, 60)).toBe(800);
    expect(() => frameToSample(1, 7)).toThrow(/不是整数/);
  });
});

describe('剪辑表：展开逐截', () => {
  it('起含止不含；到 展开成一串整段（起管头一段、止管末一段）；成片帧首尾相接', () => {
    const p = expand('"片段" = [ { "段" = "1-乙", "起" = 0.5, "止" = 1.5 }, { "黑场" = 0.05 }, { "段" = "1-甲", "到" = "1-丙", "起" = 1, "止" = 0.5 } ]');
    expect(p.map((x) => [x.kind, x.segment, x.from, x.to, x.filmStart, x.frameCount])).toEqual([
      ['segment', '1-乙', 30, 90, 0, 60],
      ['black', null, 0, 0, 60, 3],
      ['segment', '1-甲', 60, 120, 63, 60],
      ['segment', '1-乙', 0, 180, 123, 180],
      ['segment', '1-丙', 0, 30, 303, 30],
    ]);
  });

  it('截点默认淡 5 毫秒（240 样本），整部作品里本来接着的段缝不淡；给了声淡就照给的', () => {
    const p = expand('"片段" = [ { "段" = "1-乙", "起" = 0.5, "止" = 1.5 }, { "段" = "1-甲", "到" = "1-乙", "声淡入" = 0.01, "声淡出" = 0.1 } ]');
    expect(p.map((x) => [x.fadeInSamples, x.fadeOutSamples])).toEqual([[240, 240], [480, 0], [0, 4800]]);
    // 前一截正好停在下一截的起点（乙 1.5 秒接乙 1.5 秒）：不淡
    const q = expand('"片段" = [ { "段" = "1-乙", "止" = 1.5 }, { "段" = "1-乙", "起" = 1.5 } ]');
    expect(q.map((x) => [x.fadeInSamples, x.fadeOutSamples])).toEqual([[240, 0], [0, 240]]);
  });

  it('定格：停在前一截最后一帧，静音；声淡出给在前一截末尾', () => {
    const p = expand('"片段" = [ { "段" = "1-丙", "止" = 0.5, "定格" = 0.6, "声淡出" = 0.3 } ]');
    expect(p.map((x) => [x.kind, x.from, x.to, x.filmStart, x.frameCount, x.fadeOutSamples])).toEqual([
      ['segment', 0, 30, 0, 30, 14400],
      ['freeze', 29, 30, 30, 36, 0],
    ]);
  });

  it('画淡入给头一截、画淡出给末一截（按帧）；有定格时画淡出给定格那截；黑场不淡；画淡比截长报错', () => {
    const p = expand('"片段" = [ { "段" = "1-甲", "到" = "1-乙", "画淡入" = 0.5, "画淡出" = 0.25 }, { "黑场" = 0.25 }, { "段" = "1-丙", "止" = 0.5, "定格" = 0.6, "画淡出" = 0.4 } ]');
    expect(p.map((x) => [x.kind, x.segment, x.pictureFadeInFrames, x.pictureFadeOutFrames])).toEqual([
      ['segment', '1-甲', 30, 0],
      ['segment', '1-乙', 0, 15],
      ['black', null, 0, 0],
      ['segment', '1-丙', 0, 0],
      ['freeze', '1-丙', 0, 24],
    ]);
    expect(() => expand('"片段" = [ { "段" = "1-甲", "止" = 0.1, "画淡入" = 0.5 } ]')).toThrow(/画淡 0.5 秒比这一截/);
  });

  it('清单里没有的段、到排在前面、止超出段长、不到一帧、声淡比截还长都报错', () => {
    expect(() => expand('"片段" = [ { "段" = "1-丁" } ]')).toThrow(/清单里没有段「1-丁」/);
    expect(() => expand('"片段" = [ { "段" = "1-乙", "到" = "1-甲" } ]')).toThrow(/排在「1-乙」前面/);
    expect(() => expand('"片段" = [ { "段" = "1-甲", "止" = 2.5 } ]')).toThrow(/只有 120 帧/);
    expect(() => expand('"片段" = [ { "段" = "1-甲", "起" = 1, "止" = 1.005 } ]')).toThrow(/不到一帧/);
    expect(() => expand('"片段" = [ { "段" = "1-甲", "止" = 0.1, "声淡出" = 0.5 } ]')).toThrow(/比这一截/);
  });

  it('逐截表：一截一行，段内、成片的帧和秒', () => {
    const p = expand('"片段" = [ { "段" = "1-乙", "起" = 0.5, "止" = 1.5, "注" = "高光" }, { "黑场" = 0.05 } ]');
    const rows = cutTableTsv(p, 60, new Map([['1-乙', 'f'.repeat(64)]])).trim().split('\n').map((l) => l.split('\t'));
    expect(rows[1]).toEqual(['1', '1', '段', '1-02', '1-乙', 'f'.repeat(16), '30', '90', '0.500', '1.500', '0', '60', '0.000', '1.000', '60', '5.0', '5.0', '0', '0', '高光']);
    expect(rows[2]!.slice(0, 5)).toEqual(['2', '2', '黑场', '', '']);
  });
});

describe('剪辑表：声音截接淡', () => {
  // 每段的「wav」：双声道交错，值 = 段号 + 样本号 / 1e6，能认出取的是哪一段第几个样本
  const pcm = (k: number, frames: number) => {
    const n = frames * 800;
    const x = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) x[i * 2] = x[i * 2 + 1] = k + i / 1e6;
    return x;
  };
  const sources: Record<string, Float32Array> = { '1-甲': pcm(1, 120), '1-乙': pcm(2, 180), '1-丙': pcm(3, 40) };

  it('按样本截、首尾淡、黑场静音；wav 比段短的补静音', () => {
    const p = expand('"片段" = [ { "段" = "1-乙", "起" = 0.5, "止" = 1.5 }, { "黑场" = 0.05 }, { "段" = "1-丙" } ]');
    const out = mixCutSound(p, (k) => sources[k]!, 60);
    expect(out.length).toBe((60 + 3 + 60) * 800 * 2);
    // 第一截从乙的第 24000 个样本起；淡入第 0 个样本是 0、第 240 个样本起原样
    expect(out[0]).toBe(0);
    expect(out[240 * 2]).toBeCloseTo(2 + (24000 + 240) / 1e6, 5);
    expect(out[120 * 2]).toBeCloseTo((2 + (24000 + 120) / 1e6) * 0.5, 5);
    // 淡出：最后一个样本是 0
    expect(out[(48000 - 1) * 2]).toBe(0);
    // 黑场静音
    expect(out[(48000 + 100) * 2]).toBe(0);
    // 丙的 wav 只有 40 帧：后 20 帧补静音
    const c = (60 + 3) * 800;
    expect(out[(c + 1000) * 2]).toBeCloseTo(3 + 1000 / 1e6, 5);
    expect(out[(c + 40 * 800 + 10) * 2]).toBe(0);
  });

  it('整部作品里接着的两截不淡，样本原样接上', () => {
    const p = expand('"片段" = [ { "段" = "1-甲", "到" = "1-乙", "起" = 1, "止" = 1 } ]');
    const out = mixCutSound(p, (k) => sources[k]!, 60);
    const seam = 60 * 800;
    expect(out[(seam - 1) * 2]).toBeCloseTo(1 + 95999 / 1e6, 5);
    expect(out[seam * 2]).toBeCloseTo(2, 5);
  });
});

describe('剪辑表：字幕、时间轴搬到成片', () => {
  const screen = (char: string, start: number, end: number): SubtitleScreen => ({ char, 位置: '下' as SubtitleScreen['位置'], 起帧: start, 止帧: end, 句: char, character: '甲', segment: '1-乙', basis: '开口' });

  it('截到一半的字幕照截，开头借来的和正片里的各算一屏；相邻两截接着的同一屏并成一屏；定格延续停住那帧上的屏', () => {
    const screens = [screen('一', 140, 200), screen('二', 250, 320)];
    const p = expand('"片段" = [ { "段" = "1-乙", "起" = 0.5, "止" = 1 }, { "黑场" = 0.05 }, { "段" = "1-乙", "到" = "1-丙", "起" = 2, "止" = 0.2, "定格" = 0.5 } ]');
    // 第一截是乙 30–60 帧（全片 150–180）：屏一截成 [0, 30)；第二截起乙 120 帧（全片 240）：屏二从 10 帧起，跨乙丙段缝连着到丙 12 帧（全片 312），定格又延续 30 帧到 135
    expect(remapScreens(screens, p, segMap).map((s) => [s.char, s.起帧, s.止帧])).toEqual([
      ['一', 0, 30],
      ['二', 43, 135],
    ]);
  });

  it('时间轴：段轨一截一块，声音块按截的范围截过来、入点跟着挪，被截掉尾巴的标出来；开头借来的和正片里同一个声音不连成一条', () => {
    const music: TimelineAudio = {
      id: '1-乙/0', segment: '1-乙', kind: '配乐', name: '曲', asset: '配乐/曲', startSec: 2, durSec: 3, inSec: 10, rate: 1, loop: false,
      gainDb: -10, endGainDb: -10, fadeOutSec: null, group: '场声音:曲', fileDurSec: 100, cutAtSegEnd: false, cutReason: null,
    };
    const body: TimelineBody = {
      segments: [],
      shots: [{ name: '镜1', startSec: 0, startFrame: 0, segment: '1-甲' }, { name: '镜2', startSec: 2.5, startFrame: 150, segment: '1-乙' }],
      markers: [{ name: 'hit', sec: 2.75, segment: '1-乙' }],
      audio: [music],
    };
    const p = expand('"片段" = [ { "段" = "1-乙", "起" = 0.5, "止" = 1 }, { "黑场" = 0.05 }, { "段" = "1-乙", "起" = 2 } ]');
    const t = remapTimeline(body, p, segMap, 60);
    expect(t.segments.map((s) => [s.key, s.serial, s.startFrame, s.frameCount, (s as { inFrame?: number }).inFrame])).toEqual([['1-乙', '1-02', 0, 30, 30], ['黑场', null, 30, 3, undefined], ['1-乙', '1-02', 33, 60, 120]]);
    expect(t.shots.map((s) => [s.name, s.startFrame])).toEqual([['镜2', 0], ['黑场', 30], ['镜2', 33]]);
    expect(t.markers.map((m) => [m.name, m.sec])).toEqual([['hit', 0.25]]);
    expect(t.audio.map((a) => [a.startSec, a.durSec, a.inSec, a.cutAtSegEnd, a.cutReason])).toEqual([[0, 0.5, 10.5, true, '剪辑表截断'], [0.55, 1, 12, false, null]]);
    expect(t.audio[0]!.group).not.toBe(t.audio[1]!.group);
  });
});

describe('剪辑表：配乐', () => {
  const table = '"片段" = [ { "段" = "1-甲" } ]\n';
  it('顶层 配乐 认资产、起、曲起、淡入、淡出、注，没写的秒是 0；没写配乐是 null，片段照读', () => {
    const text = table + '"配乐" = { "资产" = "配乐/甲", "起" = 0.5, "淡出" = 2, "注" = "试" }\n';
    expect(parseCutList(text)).toHaveLength(1);
    expect(parseCutMusic(text)).toEqual({ asset: '配乐/甲', startSec: 0.5, fromSec: 0, fadeInSec: 0, fadeOutSec: 2, note: '试' });
    expect(parseCutMusic(table)).toBeNull();
  });

  it('写错键、缺资产、负秒、写成数组都报错（一个视频只用一首）', () => {
    expect(() => parseCutMusic(table + '"配乐" = { "资产" = "配乐/甲", "增益" = -6 }')).toThrow(/不认识「增益」/);
    expect(() => parseCutMusic(table + '"配乐" = { "起" = 1 }')).toThrow(/资产/);
    expect(() => parseCutMusic(table + '"配乐" = { "资产" = "配乐/甲", "淡入" = -1 }')).toThrow(/不小于 0/);
    expect(() => parseCutMusic(table + '"配乐" = [ { "资产" = "配乐/甲" } ]')).toThrow(/一张表/);
  });

  it('按 起、曲起 对齐，整条乘增益，头尾线性淡，超出成片的截掉', () => {
    const rate = 10;
    const sound = new Float32Array(20 * 2).fill(1); // 成片 2 秒
    const music = new Float32Array(30 * 2).fill(2); // 曲子 3 秒
    const span = mixMusicBed(sound, music, { asset: '配乐/甲', startSec: 0.5, fromSec: 1, fadeInSec: 0.2, fadeOutSec: 0.4, note: null }, 0.5, rate);
    expect(span).toEqual({ fromSample: 5, toSample: 20 }); // 曲子还剩 2 秒，成片只剩 1.5 秒
    const left = Array.from({ length: 20 }, (_, i) => +sound[i * 2]!.toFixed(3));
    // 前 5 个样本没配乐；淡入 2 个样本（0、0.5）；中间 1 + 2×0.5 = 2；最后 4 个样本淡出到 0
    expect(left).toEqual([1, 1, 1, 1, 1, 1, 1.5, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1.75, 1.5, 1.25, 1]);
    expect(sound[13]).toBe(sound[12]);
  });

  it('起 过了成片结尾放不出声就报错', () => {
    expect(() => mixMusicBed(new Float32Array(20), new Float32Array(20), { asset: '配乐/甲', startSec: 2, fromSec: 0, fadeInSec: 0, fadeOutSec: 0, note: null }, 1, 10)).toThrow(/放不出声/);
  });
});
