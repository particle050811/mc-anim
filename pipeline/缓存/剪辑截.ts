// 剪辑表出片（出片/剪成片.ts）按截缓存：每截从切片截出来重压的小片按内容键存下，截没变下次直接用（12-05 基建梳理第 10 项：古城发布版每次全部重压，「压成片」290～418 秒）。
//   cache/剪辑截/<作品>/<键>.mp4 是小片，<键>.json 记键的各项、源切片、当初压了几秒（命中时报省了多少）；mp4 的修改时间是最后一次用的时间（命中时推到现在）。
//   键：源切片的内容 sha256（同指纹 --rerender 字节会变，.agents/memory/优化/渲染性能.md「同一份画面压两遍」）、这一截的 ffmpeg 参数（种类、起止帧、定格、画淡、编码参数、尺寸、帧率都在里面）、级别、ffmpeg 和 x264 的版本。
//   存：小片在出片的 _工作 夹里压完、核过帧数，才硬链接进来（link 不覆盖、一步出现），别的检出同时出片读不到半截；同键已经有了就留已有的。
//   取：硬链接进 _工作 夹再接，gc 这时删了缓存也不影响这次出片；链接时已经被回收了就当没命中。
//   回收（anim cache gc 的「剪辑截」）：规则和为什么见 planCutPieces。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { runCapture, runCaptureBytes } from '../环境/子进程.ts';
import { atomicWrite } from '../渲/母版.ts';
import { isTempName, type KeepReason, type PlainFile, type WithReasons } from './回收.ts';

/** 键和 <键>.json 的格式版本：改了键的算法就加 1，旧的自然不再命中，按天数回收 */
export const cutPieceFormat = 1;

/** 键的各项。args 是这一截的 ffmpeg 参数，输入、输出路径换成占位（路径不影响输出字节） */
export type CutPieceKeyInput = {
  encoder: string;
  /** 源切片的内容 sha256；黑场 null */
  sliceSha: string | null;
  level: string;
  fps: number;
  width: number;
  height: number;
  kind: string;
  from: number;
  to: number;
  frameCount: number;
  pictureFadeInFrames: number;
  pictureFadeOutFrames: number;
  args: readonly string[];
};

/** 键：各项按固定顺序排成数组再 sha256，取前 32 位 */
export const cutPieceKey = (x: CutPieceKeyInput) =>
  crypto
    .createHash('sha256')
    .update(JSON.stringify([cutPieceFormat, x.encoder, x.sliceSha, x.level, x.fps, x.width, x.height, x.kind, x.from, x.to, x.frameCount, x.pictureFadeInFrames, x.pictureFadeOutFrames, [...x.args]]))
    .digest('hex')
    .slice(0, 32);

/**
 * 编码器的身份：ffmpeg -version 全文（各库版本、编译选项）加 x264 写在码流里的版本（Homebrew 单升 x264 时 ffmpeg 版本号不变）。
 * x264 的版本从压一帧 64×64 的码流里读（约 0.1 秒）
 */
export const encoderIdentity = (ffmpeg: string): string => {
  const version = runCapture([ffmpeg, '-version']).trim();
  const probe = runCaptureBytes([ffmpeg, '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=64x64:r=60', '-frames:v', '1', '-c:v', 'libx264', '-f', 'h264', '-']).toString('latin1');
  return `${version}\n${/x264 - core \d+ r\d+ [0-9a-f]+/.exec(probe)?.[0] ?? 'x264 版本认不出'}`;
};

/** <键>.json：键的各项、源切片（相对数据根，gc 看它还在不在）、当初压了几秒 */
export type CutPieceMeta = { format: number; key: string; work: string; segment: string | null; slice: string | null; input: CutPieceKeyInput; encodeSec: number; createdAt: string };

const pieceFiles = (dir: string, key: string) => ({ video: path.join(dir, `${key}.mp4`), meta: path.join(dir, `${key}.json`) });
const errorCode = (e: unknown) => (e as NodeJS.ErrnoException).code;

/** 硬链接；跨盘、文件系统不支持就整份复制。dest 已经在就抛 */
const linkOrCopy = (from: string, dest: string) => {
  try {
    fs.linkSync(from, dest);
  } catch (e) {
    if (errorCode(e) !== 'EXDEV' && errorCode(e) !== 'EPERM' && errorCode(e) !== 'ENOTSUP') throw e;
    fs.copyFileSync(from, dest, fs.constants.COPYFILE_EXCL);
  }
};

/**
 * 命中就把小片链接到 dest、修改时间推到现在（gc 按它算多久没用），返回当初压了几秒（.json 读不出是 null）；没有、或刚被回收了返回 null。
 * slice：这次用的源切片（相对数据根）。和 .json 记的不同就改记这次的：认指纹把旧切片克隆到新指纹名下时内容（键）不变、路径变了，gc 看路径在不在
 */
export const takeCutPiece = (dir: string, key: string, dest: string, slice: string | null, now = Date.now()): { encodeSec: number | null } | null => {
  const f = pieceFiles(dir, key);
  try {
    linkOrCopy(f.video, dest);
  } catch (e) {
    if (errorCode(e) === 'ENOENT') return null;
    throw e;
  }
  try {
    fs.utimesSync(f.video, new Date(now), new Date(now));
  } catch {
    // 只读盘：少记一次用过，不影响出片
  }
  try {
    const meta = JSON.parse(fs.readFileSync(f.meta, 'utf8')) as CutPieceMeta;
    if (slice !== null && meta.slice !== slice) atomicWrite(f.meta, JSON.stringify({ ...meta, slice }, null, 2) + '\n');
    return { encodeSec: typeof meta.encodeSec === 'number' ? meta.encodeSec : null };
  } catch {
    return { encodeSec: null };
  }
};

/**
 * 压好、核过帧数的小片存进缓存：先写 <键>.json，再把 mp4 硬链接进来（link 不覆盖，别的检出先存了同键的就留它的：同样的输入压的）。
 * 跨盘链接不上就先复制成 .写入中-<pid> 再链接。返回 false 是已经有了
 */
export const storeCutPiece = (dir: string, key: string, file: string, meta: CutPieceMeta): boolean => {
  const f = pieceFiles(dir, key);
  if (fs.existsSync(f.video)) return false;
  atomicWrite(f.meta, JSON.stringify(meta, null, 2) + '\n');
  const linkIn = (from: string) => {
    try {
      fs.linkSync(from, f.video);
      return true;
    } catch (e) {
      if (errorCode(e) === 'EEXIST') return false;
      throw e;
    }
  };
  try {
    return linkIn(file);
  } catch (e) {
    if (errorCode(e) !== 'EXDEV' && errorCode(e) !== 'EPERM' && errorCode(e) !== 'ENOTSUP') throw e;
    const tmp = path.join(dir, `${key}.写入中-${process.pid}.mp4`);
    try {
      fs.copyFileSync(file, tmp);
      return linkIn(tmp);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
};

// ---------- 回收 ----------

/** 小片：path 是 mp4，metaPath 是旁边的 .json（没有是 null），modifiedAt 是 mp4 的修改时间（最后一次用）；残留：没有 mp4 的 .json、写到一半的临时文件 */
export type CutPieceEntry = PlainFile & { work: string; type: '小片' | '残留'; metaPath: string | null; slice: string | null; sliceGone: boolean };
export type CutPieceScan = { entries: CutPieceEntry[]; unknownFiles: (PlainFile & { name: string })[] };

const pieceName = /^([0-9a-f]{32})\.(mp4|json)$/;

const readSlice = (metaPath: string): string | null => {
  try {
    const slice = (JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Partial<CutPieceMeta>).slice;
    return typeof slice === 'string' ? slice : null;
  } catch {
    return null;
  }
};

/** .json 记的源切片已经不在了（.json 没有、读不出、黑场不算）。gc 删前再看一遍：这期间命中过的会改记新路径 */
export const cutPieceSliceGone = (metaPath: string | null, dataRoot: string) => {
  const slice = metaPath ? readSlice(metaPath) : null;
  return slice !== null && !fs.existsSync(path.join(dataRoot, ...slice.split('/')));
};

/** 扫 cache/剪辑截/<作品>/；works 给了只看这几部。源切片在不在按 .json 记的路径（相对 dataRoot）看 */
export const scanCutPieces = (root: string, dataRoot: string, works: readonly string[] = []): CutPieceScan => {
  const r: CutPieceScan = { entries: [], unknownFiles: [] };
  if (!fs.existsSync(root)) return r;
  for (const work of fs.readdirSync(root).sort()) {
    const dir = path.join(root, work);
    if (!fs.statSync(dir).isDirectory() || (works.length && !works.includes(work))) continue;
    const names = fs.readdirSync(dir).sort();
    const nameSet = new Set(names);
    for (const name of names) {
      const p = path.join(dir, name);
      const st = fs.lstatSync(p, { throwIfNoEntry: false });
      if (!st) continue;
      const m = pieceName.exec(name);
      if (st.isFile() && m?.[2] === 'mp4') {
        const metaPath = nameSet.has(`${m[1]}.json`) ? path.join(dir, `${m[1]}.json`) : null;
        const metaSize = metaPath ? (fs.statSync(metaPath, { throwIfNoEntry: false })?.size ?? 0) : 0;
        r.entries.push({ path: p, size: st.size + metaSize, modifiedAt: st.mtimeMs, work, type: '小片', metaPath, slice: metaPath ? readSlice(metaPath) : null, sliceGone: cutPieceSliceGone(metaPath, dataRoot) });
      } else if (st.isFile() && m?.[2] === 'json') {
        if (!nameSet.has(`${m[1]}.mp4`)) r.entries.push({ path: p, size: st.size, modifiedAt: st.mtimeMs, work, type: '残留', metaPath: null, slice: null, sliceGone: false });
      } else if (st.isFile() && isTempName(name)) r.entries.push({ path: p, size: st.size, modifiedAt: st.mtimeMs, work, type: '残留', metaPath: null, slice: null, sliceGone: false });
      else r.unknownFiles.push({ path: p, name: `${work}/${name}`, size: st.size, modifiedAt: st.mtimeMs });
    }
  }
  return r;
};

const dayMs = 24 * 3600 * 1000;

/**
 * 留不留（Agent 12-06 定，没问用户）：
 *   源切片没了的删（重渲换了指纹、母版 gc 删了旧切片：键里是那份切片的内容，这截再也命中不了），不管多久前用过；
 *   别的 days 天内用过的留：一张剪辑表多半是几天里反复改（古城发布版 12-05～12-06 出了 12 次，看了平台数据隔天又改），7 天同逐帧校验的基准图；
 *   再久没用的删：整张表冷着重压一遍也只要几分钟（古城 86 秒 4K 约 6 分钟），不值得长留。
 *   残留（没有 mp4 的 .json、跨盘复制到一半的临时文件）1 天内留，可能正在存。
 */
export const planCutPieces = (entries: readonly CutPieceEntry[], o: { now: number; days: number }): WithReasons<CutPieceEntry>[] =>
  entries.map((e) => {
    const reasons: KeepReason[] = [];
    if (e.type === '残留') {
      if (o.now - e.modifiedAt < dayMs) reasons.push({ type: '近期', note: '1 天内，可能正在存' });
    } else if (!e.sliceGone && o.now - e.modifiedAt < o.days * dayMs) reasons.push({ type: '近期', note: `${o.days} 天内用过` });
    return { ...e, reason: reasons };
  });
