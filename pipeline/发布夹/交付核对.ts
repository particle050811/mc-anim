// 交付和当前代码对不对得上（用户定的发布步骤：交付要和合进 main 的代码对得上，anim stale 0 段过期）：
// 交付 manifest 记了每截用的画面指纹，和这份代码按同一档现算的比（同 anim stale、anim film 的算法，渲/段产物.ts）。
// 不一样的看现在这个指纹是不是 anim reuse 从交付那个认下来的（段签的 reuse 链，决策/0013），是就算对得上；剪辑表出的再比表的原文。
import fs from 'node:fs';
import path from 'node:path';
import { renderLevels, type RenderLevel } from '../../engine/段/设置值.ts';
import { loadAllSegments } from '../清单/清单.ts';
import { segmentProducts } from '../渲/段产物.ts';
import { filmProfile } from '../渲/设置.ts';
import { readSegStamp } from '../验收/段签.ts';

export type DeliveryManifest = {
  work: string;
  name: string;
  level: RenderLevel;
  filmProfile?: string;
  fps: number;
  totalFrameCount: number;
  durationSec: number;
  code: { commit: string; dirty: boolean } | null;
  trial?: unknown;
  cut?: { file: string; text: string };
  loudness?: { filmLufs?: number; truePeakDbtp?: number };
  segment: { key: string; pictureFingerprint: string | null }[];
  file: { film: string };
};

/** 读交付夹的 manifest.json（anim film 写的）；试看片、缺字段的报错 */
export const readDeliveryManifest = (dir: string): DeliveryManifest => {
  const f = path.join(dir, 'manifest.json');
  if (!fs.existsSync(f)) throw new Error(`${dir} 里没有 manifest.json：要给 anim film 出的交付夹`);
  const m = JSON.parse(fs.readFileSync(f, 'utf8')) as DeliveryManifest;
  if (m.trial !== undefined) throw new Error(`${dir} 是试看片（manifest 有 trial），不能发布`);
  if (typeof m.work !== 'string' || !Array.isArray(m.segment) || typeof m.file?.film !== 'string' || !renderLevels.includes(m.level)) throw new Error(`${f} 缺 work、level、segment、file.film，认不出`);
  return m;
};

export type SegVerdict = { key: string; delivered: string | null; current: string | null; state: '一致' | '认指纹沿用' | '过期' | '不在清单' | '没记指纹' };
/** assetIds：交付里各段用到的资产 id（指纹明细记的） */
export type DeliveryCheck = { verdicts: SegVerdict[]; cut: { file: string; same: boolean | null } | null; problems: string[]; notes: string[]; assetIds?: string[] };

/**
 * 纯判断：current 是段键 → 现算的画面指纹；reuseSources(段键, 指纹) 是这个指纹沿用自哪些指纹（链上全部）；cutNow 是剪辑表现在的原文（文件没了是 null）。
 * 同一段截了几截只判一次。
 */
export const judgeDelivery = (m: DeliveryManifest, current: ReadonlyMap<string, string>, reuseSources: (key: string, fp: string) => readonly string[], cutNow: string | null, profileNow?: string): DeliveryCheck => {
  const verdicts: SegVerdict[] = [];
  const seen = new Set<string>();
  for (const s of m.segment) {
    const delivered = s.pictureFingerprint ?? null;
    const id = `${s.key}\n${delivered}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const now = current.get(s.key) ?? null;
    const state: SegVerdict['state'] = !delivered ? '没记指纹' : now === null ? '不在清单' : now === delivered ? '一致' : reuseSources(s.key, now).includes(delivered) ? '认指纹沿用' : '过期';
    verdicts.push({ key: s.key, delivered, current: now, state });
  }
  const problems: string[] = [];
  const notes: string[] = [];
  for (const v of verdicts) {
    if (v.state === '过期') problems.push(`${v.key}：交付用的画面指纹 ${v.delivered!.slice(0, 16)}，这份代码现算是 ${v.current!.slice(0, 16)}（anim stale ${v.key} 看是哪项变了）`);
    else if (v.state === '不在清单') problems.push(`${v.key}：这份代码的清单里没有这段了`);
    else if (v.state === '没记指纹') problems.push(`${v.key}：交付 manifest 没记画面指纹，核不了`);
  }
  let cut: DeliveryCheck['cut'] = null;
  if (m.cut) {
    cut = { file: m.cut.file, same: cutNow === null ? null : cutNow === m.cut.text };
    if (cutNow === null) problems.push(`剪辑表 ${m.cut.file} 这份代码里没有了`);
    else if (!cut.same) problems.push(`剪辑表 ${m.cut.file} 和出交付时的原文不一样（交付 manifest 的 cut.text）`);
  }
  if (profileNow && m.filmProfile && profileNow !== m.filmProfile) notes.push(`交付是成片档 ${m.filmProfile} 出的，现在的成片档是 ${profileNow}（指纹按现在的档算）`);
  return { verdicts, cut, problems, notes };
};

/** 段签里的沿用链：这个指纹沿用自谁、真渲出它的是谁，一直往上找 */
const reuseChain = (work: string) => (key: string, fp: string) => {
  const r: string[] = [];
  let at = fp;
  for (let i = 0; i < 32; i++) {
    const reuse = readSegStamp(key, at, work)?.reuse;
    if (!reuse || r.includes(reuse.reusedFrom)) break;
    r.push(reuse.reusedFrom, reuse.origRender);
    at = reuse.reusedFrom;
  }
  return r;
};

/** 按当前作品（调用方先切好）现算交付里各段的指纹再判；codeDir 是读剪辑表的代码根 */
export const checkDeliveryAgainstCode = async (m: DeliveryManifest, codeDir: string): Promise<DeliveryCheck> => {
  const all = await loadAllSegments();
  const wanted = new Set(m.segment.map((s) => s.key));
  const picked = all.filter((s) => wanted.has(s.key));
  const products = picked.length ? await segmentProducts(all, picked, m.level) : [];
  const current = new Map(products.map((p) => [p.segment.key, p.pictureFingerprint.fingerprint]));
  const cutPath = m.cut ? path.join(codeDir, ...m.cut.file.split('/')) : null;
  const cutNow = cutPath && fs.existsSync(cutPath) ? fs.readFileSync(cutPath, 'utf8') : null;
  return { ...judgeDelivery(m, current, reuseChain(m.work), cutNow, filmProfile().name), assetIds: products.flatMap((p) => Object.keys(p.pictureFingerprint.detail.asset)) };
};
