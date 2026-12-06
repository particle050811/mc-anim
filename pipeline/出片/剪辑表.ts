// 剪辑表：发布版的剪法（用户 12-05 定古城单独发布、只留古城那一截、开头 2 秒要钩子），写在作品目录 发布/<名>.toml，anim film --cut 照它出片（决策/0019）。
// 这里是纯函数：读表、展开成逐截（成片帧）、声音按样本截接淡、把整部作品时间轴上的字幕屏、声音块、镜头、事件搬到成片上；不碰文件和 ffmpeg（那些在 剪成片.ts）。
// 时间一律段内秒，按成片帧率对到最近的一帧；起含、止不含，同 段.ts 的窗口 [startSec, endSec)。
import { parse } from 'smol-toml';
import type { SubtitleScreen } from '../合成/字幕.ts';
import { joinContinuations, type TimelineAudio, type TimelineBody, type TimelineSegment, type TimelineShot } from './时间轴.ts';

export const cutSampleRate = 48000;
/** 截点默认淡入淡出 5 毫秒：只防爆音，听不出淡 */
export const defaultDeclickSec = 0.005;
/** 逐截里黑场、定格在时间轴段轨上的名字 */
export const blackKey = '黑场';
export const freezeKey = '定格';

export type CutEntry =
  | { kind: 'segment'; segment: string; until: string | null; startSec: number | null; endSec: number | null; freezeSec: number | null; fadeInSec: number | null; fadeOutSec: number | null; pictureFadeInSec: number | null; pictureFadeOutSec: number | null; note: string | null }
  | { kind: 'black'; sec: number; note: string | null };

/** 一段在整部作品正片里的位置（帧是成片帧率的帧） */
export type CutSegInfo = { key: string; serial: string | null; frameCount: number; workStartFrame: number };

export type CutPiece = {
  kind: 'segment' | 'black' | 'freeze';
  /** 段键；黑场是 null */
  segment: string | null;
  serial: string | null;
  /** 段内起帧（含）；定格是停住的那一帧 */
  from: number;
  /** 段内止帧（不含）；定格是停住那帧 + 1 */
  to: number;
  filmStart: number;
  frameCount: number;
  /** 这截声音开头、结尾淡几个样本（和前后一截在整部作品里本来就接着的是 0） */
  fadeInSamples: number;
  fadeOutSamples: number;
  /** 画面开头从黑淡入、结尾淡到黑各几帧（画淡入、画淡出；没写是 0） */
  pictureFadeInFrames: number;
  pictureFadeOutFrames: number;
  note: string | null;
  /** 剪辑表第几条（从 1 起） */
  entry: number;
};

const segmentKeys = new Set(['段', '到', '起', '止', '定格', '声淡入', '声淡出', '画淡入', '画淡出', '注']);
const blackKeys = new Set(['黑场', '注']);

const num = (v: unknown, label: string, at: string): number | null => {
  if (v === undefined) return null;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`剪辑表第 ${at} 条：${label} 要写秒数（数字），现在是 ${JSON.stringify(v)}`);
  return v;
};
const str = (v: unknown, label: string, at: string): string | null => {
  if (v === undefined) return null;
  if (typeof v !== 'string' || !v) throw new Error(`剪辑表第 ${at} 条：${label} 要写字符串`);
  return v;
};

/** 读剪辑表原文：顶层 片段 = [ {…}, … ]（也认 [[片段]]），可选 说明；不认识的键报错，免得写错字悄悄不生效 */
export const parseCutList = (text: string, label = '剪辑表'): CutEntry[] => {
  let doc: Record<string, unknown>;
  try {
    doc = parse(text) as Record<string, unknown>;
  } catch (e) {
    throw new Error(`${label} 不是合法的 TOML：${(e as Error).message}`);
  }
  for (const k of Object.keys(doc)) if (k !== '片段' && k !== '说明' && k !== '配乐') throw new Error(`${label}：顶层只认 片段、说明、配乐，不认识「${k}」`);
  const raw = doc['片段'];
  if (!Array.isArray(raw) || !raw.length) throw new Error(`${label}：要有 片段 = [ … ]，至少一条`);
  return raw.map((item, i): CutEntry => {
    const at = String(i + 1);
    if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new Error(`${label} 第 ${at} 条要是 { 段 = "…" } 或 { 黑场 = 秒 }`);
    const o = item as Record<string, unknown>;
    if ('黑场' in o) {
      for (const k of Object.keys(o)) if (!blackKeys.has(k)) throw new Error(`${label} 第 ${at} 条是黑场，不认识「${k}」（黑场只写 黑场、注）`);
      const sec = num(o['黑场'], '黑场', at)!;
      if (!(sec > 0)) throw new Error(`${label} 第 ${at} 条：黑场要大于 0 秒`);
      return { kind: 'black', sec, note: str(o['注'], '注', at) };
    }
    for (const k of Object.keys(o)) if (!segmentKeys.has(k)) throw new Error(`${label} 第 ${at} 条不认识「${k}」（段的一截认 ${[...segmentKeys].join('、')}；黑场写 { 黑场 = 秒 }）`);
    const segment = str(o['段'], '段', at);
    if (!segment) throw new Error(`${label} 第 ${at} 条要写 段 = "<段键>" 或 黑场 = 秒`);
    const entry: CutEntry = {
      kind: 'segment', segment, until: str(o['到'], '到', at), startSec: num(o['起'], '起', at), endSec: num(o['止'], '止', at), freezeSec: num(o['定格'], '定格', at),
      fadeInSec: num(o['声淡入'], '声淡入', at), fadeOutSec: num(o['声淡出'], '声淡出', at),
      pictureFadeInSec: num(o['画淡入'], '画淡入', at), pictureFadeOutSec: num(o['画淡出'], '画淡出', at), note: str(o['注'], '注', at),
    };
    for (const [k, v] of [['定格', entry.freezeSec], ['声淡入', entry.fadeInSec], ['声淡出', entry.fadeOutSec], ['画淡入', entry.pictureFadeInSec], ['画淡出', entry.pictureFadeOutSec], ['起', entry.startSec]] as const) if (v !== null && v < 0) throw new Error(`${label} 第 ${at} 条：${k} 不能是负数`);
    if (entry.freezeSec !== null && !(entry.freezeSec > 0)) throw new Error(`${label} 第 ${at} 条：定格要大于 0 秒`);
    return entry;
  });
};

/** 剪辑表的配乐：一首曲子整条叠在成片声音上（规矩「配乐」：一个视频只用一首、一次放完、整条固定增益、不闪避） */
export type CutMusic = { asset: string; startSec: number; fromSec: number; fadeInSec: number; fadeOutSec: number; note: string | null };
const musicKeys = new Set(['资产', '起', '曲起', '淡入', '淡出', '注']);

/** 读剪辑表顶层的 配乐 = { 资产 = "配乐/…", 起?, 曲起?, 淡入?, 淡出?, 注? }，没写是 null。
 *  起：成片第几秒开始放（默认 0）；曲起：从曲子第几秒放起（默认 0，对拍用）；淡入、淡出：秒，线性（默认 0）。淡出落在放出来的最后一段：曲子比成片长就在成片结尾淡掉 */
export const parseCutMusic = (text: string, label = '剪辑表'): CutMusic | null => {
  let doc: Record<string, unknown>;
  try {
    doc = parse(text) as Record<string, unknown>;
  } catch (e) {
    throw new Error(`${label} 不是合法的 TOML：${(e as Error).message}`);
  }
  const raw = doc['配乐'];
  if (raw === undefined) return null;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error(`${label}：配乐 写成一张表 { "资产" = "配乐/…" }（一个视频只用一首）`);
  const o = raw as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!musicKeys.has(k)) throw new Error(`${label}：配乐 不认识「${k}」（认 ${[...musicKeys].join('、')}）`);
  const asset = o['资产'];
  if (typeof asset !== 'string' || !asset) throw new Error(`${label}：配乐 要写 资产 = "<资产 id>"`);
  const sec = (k: string): number => {
    const v = o[k];
    if (v === undefined) return 0;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`${label}：配乐 的 ${k} 要写不小于 0 的秒数，现在是 ${JSON.stringify(v)}`);
    return v;
  };
  const note = o['注'];
  if (note !== undefined && typeof note !== 'string') throw new Error(`${label}：配乐 的 注 要写字符串`);
  return { asset, startSec: sec('起'), fromSec: sec('曲起'), fadeInSec: sec('淡入'), fadeOutSec: sec('淡出'), note: note ?? null };
};

/** 配乐就地加到成片声音上（双声道交错 float）：曲子第 曲起 秒对成片第 起 秒，整条乘 gain，头尾线性淡，超出成片或曲子放完就停。返回实际放到的成片样本区间 */
export const mixMusicBed = (sound: Float32Array, music: Float32Array, m: CutMusic, gain: number, rate = cutSampleRate): { fromSample: number; toSample: number } => {
  const at = Math.round(m.startSec * rate);
  const from = Math.round(m.fromSec * rate);
  const n = Math.min(sound.length / 2 - at, music.length / 2 - from);
  if (!(n > 0)) throw new Error(`配乐 ${m.asset}：起 ${m.startSec} 秒、曲起 ${m.fromSec} 秒放不出声（成片 ${(sound.length / 2 / rate).toFixed(2)} 秒，曲子 ${(music.length / 2 / rate).toFixed(2)} 秒）`);
  const fadeIn = Math.min(n, Math.round(m.fadeInSec * rate));
  const fadeOut = Math.min(n, Math.round(m.fadeOutSec * rate));
  for (let i = 0; i < n; i++) {
    let g = gain;
    if (i < fadeIn) g *= i / fadeIn;
    if (n - i <= fadeOut) g *= (n - 1 - i) / fadeOut;
    sound[(at + i) * 2] += music[(from + i) * 2]! * g;
    sound[(at + i) * 2 + 1] += music[(from + i) * 2 + 1]! * g;
  }
  return { fromSample: at, toSample: at + n };
};

/** 秒 → 帧：对到最近的一帧（2.10 秒 = 第 126 帧）；加一点余量免得 0.1×60 这类浮点误差舍错 */
export const secToFrame = (sec: number, fps: number) => Math.round(sec * fps + 1e-9);
/** 帧 → 声音样本：60 帧时一帧 800 个样本，段的 wav 第 0 个样本对着段的第 0 帧（段产物.ts 的 soundStartSec） */
export const frameToSample = (frame: number, fps: number, rate = cutSampleRate) => {
  const perFrame = rate / fps;
  if (!Number.isInteger(perFrame)) throw new Error(`${rate} Hz 在 ${fps} 帧时一帧不是整数个样本`);
  return frame * perFrame;
};

/**
 * 剪辑表展开成逐截：段的一截（到 = 一串整段，起只管头一段、止只管末一段）、黑场、定格（停在前一截最后一帧，静音）。
 * segs：整部作品正片段（清单顺序），fps：成片帧率。截点淡入淡出：给了 声淡入、声淡出 就照给的，没给的只在真截开的地方淡 5 毫秒
 * （和前一截在整部作品里本来就接着的不淡：整段接整段时声音照原片一样连着）；片头、片尾也算截点。
 */
export const expandCutList = (entries: readonly CutEntry[], segs: readonly CutSegInfo[], fps: number, rate = cutSampleRate): CutPiece[] => {
  const index = new Map(segs.map((s, i) => [s.key, i]));
  const find = (key: string, at: number) => {
    const i = index.get(key);
    if (i === undefined) throw new Error(`剪辑表第 ${at} 条：清单里没有段「${key}」（写段键，如 ${segs.slice(0, 2).map((s) => s.key).join('、')}）`);
    return i;
  };
  type Draft = Omit<CutPiece, 'filmStart' | 'fadeInSamples' | 'fadeOutSamples' | 'pictureFadeInFrames' | 'pictureFadeOutFrames'> & { fadeInSec: number | null; fadeOutSec: number | null; pictureFadeInSec: number | null; pictureFadeOutSec: number | null };
  const drafts: Draft[] = [];
  entries.forEach((e, k) => {
    const at = k + 1;
    if (e.kind === 'black') {
      const frameCount = secToFrame(e.sec, fps);
      if (frameCount < 1) throw new Error(`剪辑表第 ${at} 条：黑场 ${e.sec} 秒不到半帧`);
      drafts.push({ kind: 'black', segment: null, serial: null, from: 0, to: 0, frameCount, note: e.note, entry: at, fadeInSec: null, fadeOutSec: null, pictureFadeInSec: null, pictureFadeOutSec: null });
      return;
    }
    const first = find(e.segment, at);
    const last = e.until === null ? first : find(e.until, at);
    if (last < first) throw new Error(`剪辑表第 ${at} 条：到「${e.until}」在清单里排在「${e.segment}」前面`);
    for (let i = first; i <= last; i++) {
      const s = segs[i]!;
      const from = i === first && e.startSec !== null ? secToFrame(e.startSec, fps) : 0;
      const to = i === last && e.endSec !== null ? secToFrame(e.endSec, fps) : s.frameCount;
      if (to > s.frameCount) throw new Error(`剪辑表第 ${at} 条：${s.key} 只有 ${s.frameCount} 帧（${(s.frameCount / fps).toFixed(3)} 秒），止 ${e.endSec} 秒是第 ${to} 帧`);
      if (to - from < 1) throw new Error(`剪辑表第 ${at} 条：${s.key} 起 ${e.startSec ?? 0} 秒（第 ${from} 帧）到止 ${e.endSec ?? '段尾'}（第 ${to} 帧）不到一帧`);
      drafts.push({
        kind: 'segment', segment: s.key, serial: s.serial, from, to, frameCount: to - from, note: e.note, entry: at, fadeInSec: i === first ? e.fadeInSec : null, fadeOutSec: i === last && e.freezeSec === null ? e.fadeOutSec : null,
        pictureFadeInSec: i === first ? e.pictureFadeInSec : null, pictureFadeOutSec: i === last && e.freezeSec === null ? e.pictureFadeOutSec : null,
      });
    }
    if (e.freezeSec !== null) {
      const prev = drafts[drafts.length - 1]!;
      const frameCount = secToFrame(e.freezeSec, fps);
      if (frameCount < 1) throw new Error(`剪辑表第 ${at} 条：定格 ${e.freezeSec} 秒不到半帧`);
      // 定格静音：声淡出给在前一截的末尾（声音停在 止，画面停住）
      prev.fadeOutSec = e.fadeOutSec;
      // 画淡出给在定格这一截：停住以后再暗下去
      drafts.push({ kind: 'freeze', segment: prev.segment, serial: prev.serial, from: prev.to - 1, to: prev.to, frameCount, note: e.note, entry: at, fadeInSec: null, fadeOutSec: null, pictureFadeInSec: null, pictureFadeOutSec: e.pictureFadeOutSec });
    }
  });
  const workAt = (d: Draft, frame: number) => segs[index.get(d.segment!)!]!.workStartFrame + frame;
  const joined = (a: Draft | undefined, b: Draft | undefined) => !!a && !!b && a.kind === 'segment' && b.kind === 'segment' && workAt(a, a.to) === workAt(b, b.from);
  const toSamples = (sec: number | null, cut: boolean, d: Draft) => {
    const max = frameToSample(d.frameCount, fps, rate);
    if (sec !== null) {
      const n = Math.round(sec * rate);
      if (n > max) throw new Error(`剪辑表第 ${d.entry} 条：声淡 ${sec} 秒比这一截（${(d.frameCount / fps).toFixed(3)} 秒）还长`);
      return n;
    }
    return cut ? Math.min(Math.round(defaultDeclickSec * rate), Math.floor(max / 2)) : 0;
  };
  const toFrames = (sec: number | null, d: Draft) => {
    if (sec === null) return 0;
    const n = secToFrame(sec, fps);
    if (n > d.frameCount) throw new Error(`剪辑表第 ${d.entry} 条：画淡 ${sec} 秒比这一截（${(d.frameCount / fps).toFixed(3)} 秒）还长`);
    return n;
  };
  let filmStart = 0;
  return drafts.map((d, i) => {
    const silent = d.kind !== 'segment';
    const piece: CutPiece = {
      kind: d.kind, segment: d.segment, serial: d.serial, from: d.from, to: d.to, filmStart, frameCount: d.frameCount,
      fadeInSamples: silent ? 0 : toSamples(d.fadeInSec, !joined(drafts[i - 1], d), d),
      fadeOutSamples: silent ? 0 : toSamples(d.fadeOutSec, !joined(d, drafts[i + 1]), d),
      pictureFadeInFrames: toFrames(d.pictureFadeInSec, d), pictureFadeOutFrames: toFrames(d.pictureFadeOutSec, d),
      note: d.note, entry: d.entry,
    };
    filmStart += d.frameCount;
    return piece;
  });
};

/** 各截在整部作品时间轴上前后接得上的分成一串一串（黑场、定格单独成串）：串号给声音块的 group 区分开头借来的高光和正片里同一个声音 */
const runIndexes = (pieces: readonly CutPiece[], segs: ReadonlyMap<string, CutSegInfo>) => {
  let run = 0;
  return pieces.map((p, i) => {
    const prev = pieces[i - 1];
    const joined = prev && prev.kind === 'segment' && p.kind === 'segment' && segs.get(prev.segment!)!.workStartFrame + prev.to === segs.get(p.segment!)!.workStartFrame + p.from;
    if (i > 0 && !joined) run++;
    return run;
  });
};

/**
 * 成片声音：各截从段的声音里按样本截（不够长补静音）、首尾按 fadeIn/OutSamples 线性淡、黑场和定格静音，交错双声道 float。
 * read(段键) 给这段 wav 解成的 48 kHz 双声道交错 float（第 0 个样本对着段的第 0 帧）
 */
export const mixCutSound = (pieces: readonly CutPiece[], read: (segment: string) => Float32Array, fps: number, rate = cutSampleRate): Float32Array => {
  const total = pieces.reduce((a, p) => a + frameToSample(p.frameCount, fps, rate), 0);
  const out = new Float32Array(total * 2);
  let at = 0;
  for (const p of pieces) {
    const n = frameToSample(p.frameCount, fps, rate);
    if (p.kind === 'segment') {
      const src = read(p.segment!);
      const start = frameToSample(p.from, fps, rate);
      const avail = Math.max(0, Math.min(n, src.length / 2 - start));
      out.set(src.subarray(start * 2, (start + avail) * 2), at * 2);
      for (let i = 0; i < p.fadeInSamples; i++) {
        const g = i / p.fadeInSamples;
        out[(at + i) * 2] *= g;
        out[(at + i) * 2 + 1] *= g;
      }
      for (let i = 0; i < p.fadeOutSamples; i++) {
        const g = i / p.fadeOutSamples;
        const j = at + n - 1 - i;
        out[j * 2] *= g;
        out[j * 2 + 1] *= g;
      }
    }
    at += n;
  }
  return out;
};

/** 字幕屏（整部作品正片的帧，字幕.ts 排的）搬到成片：截到一半的照截，定格期间延续停住那帧上的屏，同一屏在相邻两截里接着的并成一屏 */
export const remapScreens = (screens: readonly SubtitleScreen[], pieces: readonly CutPiece[], segs: ReadonlyMap<string, CutSegInfo>): SubtitleScreen[] => {
  const out: SubtitleScreen[] = [];
  const last = new Map<SubtitleScreen, SubtitleScreen>();
  const push = (s: SubtitleScreen, start: number, end: number) => {
    const prev = last.get(s);
    if (prev && prev.止帧 === start) {
      prev.止帧 = end;
      return;
    }
    const x = { ...s, 起帧: start, 止帧: end };
    out.push(x);
    last.set(s, x);
  };
  for (const p of pieces) {
    if (p.kind === 'black') continue;
    const base = segs.get(p.segment!)!.workStartFrame + p.from;
    for (const s of screens) {
      if (p.kind === 'freeze') {
        if (s.起帧 <= base && base < s.止帧) push(s, p.filmStart, p.filmStart + p.frameCount);
        continue;
      }
      const start = Math.max(s.起帧, base);
      const end = Math.min(s.止帧, base + p.frameCount);
      if (end > start) push(s, p.filmStart + start - base, p.filmStart + end - base);
    }
  }
  return out.sort((a, b) => a.起帧 - b.起帧);
};

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

/**
 * 时间轴（整部作品正片的时间，computeTimeline 从第一段算起）搬到成片：段轨一截一块（黑场、定格单独一块，段的块记 inFrame = 段内起帧），
 * 镜头、事件、声音块按各截的范围截过来。声音块被截开的那头增益按首尾 dB 线性插（时间轴只是给播放器看的，不进成片声音），被截掉尾巴的标 cutAtSegEnd、cutReason「剪辑表截断」；
 * group 加上串号（开头借来的高光和正片里同一个声音不连成一条），再按同一文件接着放重新连（joinContinuations）
 */
export const remapTimeline = (body: TimelineBody, pieces: readonly CutPiece[], segs: ReadonlyMap<string, CutSegInfo>, fps: number): TimelineBody => {
  const runs = runIndexes(pieces, segs);
  const segments: (TimelineSegment & { inFrame?: number; freezeOf?: string })[] = pieces.map((p) => ({
    key: p.kind === 'black' ? blackKey : p.kind === 'freeze' ? freezeKey : p.segment!,
    serial: p.kind === 'segment' ? p.serial : null,
    startSec: r6(p.filmStart / fps), durSec: r6(p.frameCount / fps), startFrame: p.filmStart, frameCount: p.frameCount,
    ...(p.kind === 'black' ? {} : { inFrame: p.from }),
    ...(p.kind === 'freeze' ? { freezeOf: p.segment! } : {}),
  }));
  const shots: TimelineShot[] = [];
  const markers: TimelineBody['markers'] = [];
  const audio: TimelineAudio[] = [];
  pieces.forEach((p, k) => {
    if (p.kind === 'black') {
      shots.push({ name: blackKey, startSec: r6(p.filmStart / fps), startFrame: p.filmStart, segment: blackKey });
      return;
    }
    if (p.kind === 'freeze') return;
    const a = segs.get(p.segment!)!.workStartFrame + p.from;
    const b = a + p.frameCount;
    const joinedBefore = k > 0 && runs[k - 1] === runs[k];
    const inside = body.shots.filter((s) => s.startFrame >= a && s.startFrame < b);
    const active = [...body.shots].reverse().find((s) => s.startFrame <= a);
    if (!joinedBefore && active && !inside.some((s) => s.startFrame === a)) shots.push({ ...active, startFrame: p.filmStart, startSec: r6(p.filmStart / fps) });
    for (const s of inside) shots.push({ ...s, startFrame: p.filmStart + s.startFrame - a, startSec: r6((p.filmStart + s.startFrame - a) / fps) });
    const [as, bs, fs] = [a / fps, b / fps, p.filmStart / fps];
    const isLast = k === pieces.length - 1 || runs[k + 1] !== runs[k];
    for (const m of body.markers) if (m.sec >= as - 1e-9 && (m.sec < bs - 1e-9 || (isLast && m.sec <= bs + 1e-9))) markers.push({ ...m, sec: r6(fs + m.sec - as) });
    for (const x of body.audio) {
      const [s, e] = [x.startSec, x.startSec + x.durSec];
      const lo = Math.max(s, as);
      const hi = Math.min(e, bs);
      if (hi - lo < 1e-6) continue;
      const gainAt = (t: number) => (x.gainDb === null || x.endGainDb === null || e - s < 1e-9 ? x.gainDb : r6(x.gainDb + ((x.endGainDb - x.gainDb) * (t - s)) / (e - s)));
      const trimmedEnd = hi < e - 1e-6;
      const inSec = x.inSec + (lo - s) * x.rate;
      audio.push({
        ...x, id: `${x.id}@${k + 1}`, startSec: r6(fs + lo - as), durSec: r6(hi - lo), inSec: r6(x.loop && x.fileDurSec ? inSec % x.fileDurSec : inSec),
        gainDb: lo > s + 1e-6 ? gainAt(lo) : x.gainDb, endGainDb: trimmedEnd ? gainAt(hi) : x.endGainDb, fadeOutSec: trimmedEnd ? null : x.fadeOutSec,
        group: x.group === null ? null : `${x.group}@${runs[k]! + 1}`, cutAtSegEnd: trimmedEnd || x.cutAtSegEnd, cutReason: trimmedEnd ? '剪辑表截断' : x.cutReason,
      });
    }
  });
  joinContinuations(audio);
  markers.sort((x, y) => x.sec - y.sec);
  return { segments, shots, markers, audio };
};

/** 逐截表（交付夹里换掉拼接表）：一截一行，段内起止、成片起止都给帧和秒 */
export const cutTableTsv = (pieces: readonly CutPiece[], fps: number, fingerprints: ReadonlyMap<string, string>) => {
  const sec = (f: number) => (f / fps).toFixed(3);
  const kindName = { segment: '段', black: blackKey, freeze: freezeKey } as const;
  return '截\t条\t类\t编号\t段\t画面指纹\t段内起帧\t段内止帧\t段内起秒\t段内止秒\t成片起帧\t成片止帧\t成片起秒\t成片止秒\t帧数\t声淡入毫秒\t声淡出毫秒\t画淡入帧\t画淡出帧\t注\n' +
    pieces.map((p, i) => [i + 1, p.entry, kindName[p.kind], p.serial ?? '', p.segment ?? '', p.segment ? (fingerprints.get(p.segment)?.slice(0, 16) ?? '') : '',
      p.kind === 'black' ? '' : p.from, p.kind === 'black' ? '' : p.to, p.kind === 'black' ? '' : sec(p.from), p.kind === 'black' ? '' : sec(p.to),
      p.filmStart, p.filmStart + p.frameCount, sec(p.filmStart), sec(p.filmStart + p.frameCount), p.frameCount,
      ((p.fadeInSamples / cutSampleRate) * 1000).toFixed(1), ((p.fadeOutSamples / cutSampleRate) * 1000).toFixed(1), p.pictureFadeInFrames, p.pictureFadeOutFrames, p.note ?? ''].join('\t') + '\n').join('');
};
