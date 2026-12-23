// 母版缓存的小件：<数据根>/cache/母版/<作品>/<段键>/ 下按指纹前 16 位起名。切片本身叫什么见 段产物.ts（<画面指纹>.mp4、<声音指纹>.wav，决策/0014）。
//   <指纹>.指纹.json  逐项展开（画面、声音各一份），出切片的记 renderCommit；<指纹>.用过 修改时间是最后一次被 film、verify 用的时间（不是账本，各文件各记各的）
//   <指纹>.检出-<哈希> 哪个检出用过这个指纹，内容是检出路径（各 worktree 共用数据根，这边算不出别的检出的当前指纹，缓存/钉.ts 靠它不删人家的）
import crypto from 'node:crypto';
import fs from 'node:fs';
import { masterDir } from '../环境/作品数据.ts';
import path from 'node:path';
import { currentCheckout } from '../环境/路径.ts';
import type { SegFingerprint } from '../指纹/指纹.ts';

export const fingerprintFile = (segKey: string, fingerprint: string, dir = masterDir(segKey)) => path.join(dir, `${fingerprint.slice(0, 16)}.指纹.json`);

/** 删旧时，近这么久被用过的不删（film、verify 正在用的） */
export const recentUseMs = 2 * 3600 * 1000;
export const usedMarkFile = (masterDir: string, fingerprint: string) => path.join(masterDir, `${fingerprint.slice(0, 16)}.用过`);
export const checkoutMarkFile = (masterDir: string, fingerprint: string, checkout = currentCheckout()) => path.join(masterDir, `${fingerprint.slice(0, 16)}.检出-${crypto.createHash('sha256').update(checkout).digest('hex').slice(0, 8)}`);
/** 记一笔「刚用过」：改这一个小文件的修改时间，再留一个这个检出用过的记号；写不了（只读数据根）就算了，不影响出片 */
export const markUsed = (masterDir: string, fingerprint: string) => {
  try {
    fs.mkdirSync(masterDir, { recursive: true });
    fs.writeFileSync(usedMarkFile(masterDir, fingerprint), `${new Date().toISOString()}\n`, 'utf8');
    fs.writeFileSync(checkoutMarkFile(masterDir, fingerprint), `${currentCheckout()}\n`, 'utf8');
  } catch {
    // 记不上只是少一层保护
  }
};

/** 先写临时名再原子改名，中途失败不留半截文件 */
export const atomicWrite = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.写入中-${process.pid}`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
};

/** 切片的像素是哪个提交渲的（出切片时记当前提交；认指纹沿用的记源头那次的提交）。认指纹在这个提交上重出旧帧（决策/0013），dirty 的不能当基准 */
export type RenderCommit = { commit: string; dirty: boolean };

export const writeFingerprint = (fp: SegFingerprint, dir = masterDir(fp.segment), renderCommit?: RenderCommit | null) =>
  atomicWrite(fingerprintFile(fp.segment, fp.fingerprint, dir), JSON.stringify({ ...fp, computedAt: new Date().toISOString(), ...(renderCommit ? { renderCommit } : {}) }, null, 2) + '\n');

/** 给已有的 .指纹.json 补画面钥匙（2026-12-23 以前的记录没有；去声音的认法改过也重写）：指纹一样就是同一批输入。修改时间照旧，历史按它排先后 */
export const rememberPictureKey = (fp: SegFingerprint, dir = masterDir(fp.segment)) => {
  const file = fingerprintFile(fp.segment, fp.fingerprint, dir);
  if (!fp.pictureKey || !fs.existsSync(file)) return;
  try {
    const record = JSON.parse(fs.readFileSync(file, 'utf8')) as SegFingerprint;
    if (record.fingerprint !== fp.fingerprint || record.pictureKey === fp.pictureKey) return;
    const { atime, mtime } = fs.statSync(file);
    atomicWrite(file, JSON.stringify({ ...record, pictureKey: fp.pictureKey }, null, 2) + '\n');
    fs.utimesSync(file, atime, mtime);
  } catch {
    // 补不上只是下次改声音要照常重渲
  }
};

/** 这段之前渲过的指纹（新的在前），anim stale 拿最近一份比差异 */
export const fingerprintHistory = (segKey: string, dir = masterDir(segKey)): (SegFingerprint & { computedAt?: string; renderCommit?: RenderCommit })[] => {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => n.endsWith('.指纹.json'))
    .map((n) => path.join(dir, n))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
    .map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
};
