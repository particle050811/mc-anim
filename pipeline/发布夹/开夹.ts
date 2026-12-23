// anim release new：开一个发布夹 发布/<作品>/<UTC 月日-时分>-<一句话>/，放成片、封面、标题和简介，00-说明.md 最前插一条（用户定的发布步骤，项目记忆 协作/release-folder.md）。
// 一次一夹、不编 V1 V2、旧的不删（用户 11-02 定）；成片从交付 cp -c 克隆，交付和当前代码对不上就不放；封面只收 B 站 16:9 一张 1920×1080（11-19 定），尺寸不对报错、不替人缩放；
// 标题和简介默认照搬上一版、一字不动（简介是用户改的）。外部调用（ffprobe、交付核对、克隆、git）都从 deps 进来，测试换掉。
import fs from 'node:fs';
import path from 'node:path';
import { folderTime } from '../环境/草稿.ts';
import { isValidTopic } from '../预览/预览.ts';
import { utcMonthDayTime } from '../运行记录/记录.ts';
import type { DeliveryCheck, DeliveryManifest } from './交付核对.ts';
import { buildEntry, insertEntry, releaseLogName } from './说明.ts';

export const blurbFileName = '标题和简介.md';
export const coverSize = { width: 1920, height: 1080 };
const coverExts = ['.png', '.jpg', '.jpeg'];

/** 发布/<作品>/ */
export const releaseRoot = (dataRoot: string, work: string) => path.join(dataRoot, '发布', work);

export const filmFileName = (fps: number, width: number, height: number) => `成片-${Number(fps.toFixed(3))}帧-${width}x${height}.mp4`;
export const coverFileName = (ext: string) => `封面-${coverSize.width}x${coverSize.height}${ext.toLowerCase() === '.jpeg' ? '.jpg' : ext.toLowerCase()}`;

/** 发布/<作品>/ 下按夹名时间最新的发布夹（夹名开头是 UTC 月日-时分，跨年按 草稿.ts 的 folderTime 算）；没有是 null */
export const latestReleaseFolder = (root: string, now: number): string | null => {
  if (!fs.existsSync(root)) return null;
  const dirs = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => ({ name: d.name, t: folderTime(d.name, now) }))
    .filter((d): d is { name: string; t: number } => d.t !== null)
    .sort((a, b) => b.t - a.t || (a.name < b.name ? 1 : -1));
  return dirs[0]?.name ?? null;
};

export type CodeState = { commit: string; dirty: boolean; branch: string | null; subject: string };

export type NewReleaseInput = {
  work: string;
  dataRoot: string;
  /** 交付夹（绝对路径） */
  deliveryDir: string;
  /** 夹名里那一句话 */
  name: string;
  cover: string;
  /** 不给就照搬上一版的 标题和简介.md */
  blurb?: string;
  now: number;
  dryRun: boolean;
};

export type NewReleaseDeps = {
  readManifest: (deliveryDir: string) => DeliveryManifest;
  checkDelivery: (m: DeliveryManifest) => Promise<DeliveryCheck>;
  probeVideo: (file: string) => { width: number; height: number; fps: number | null; frameCount: number };
  probeImage: (file: string) => { width: number; height: number };
  codeState: () => CodeState | null;
  /** 大文件克隆（Mac 上 cp -c），返回实际怎么拷的；目标已经在要抛 */
  clone: (from: string, to: string) => string;
  log: (line: string) => void;
  /** 这一版用了谁的东西、什么许可（素材来源.ts），一条一行 */
  materials: (assetIds: readonly string[], blurb: string) => string[];
};

/** 交付/<作品>/ 里没有哪一版发布记录提到的成片夹，按夹名排；大小只算 mp4 */
export const leftoverDeliveries = (dataRoot: string, work: string, releaseLog: string): { name: string; size: number }[] => {
  const root = path.join(dataRoot, '交付', work);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !releaseLog.includes(d.name))
    .map((d) => ({ name: d.name, size: fs.readdirSync(path.join(root, d.name)).filter((f) => f.endsWith('.mp4')).reduce((n, f) => n + fs.statSync(path.join(root, d.name, f)).size, 0) }))
    .filter((d) => d.size > 0)
    .sort((a, b) => (a.name < b.name ? -1 : 1));
};

/** 投稿前要提醒用户的（用户定的发布步骤） */
export const submitReminders = [
  '改编的作品补原著作者名；简介里给模组、配乐署名的几行别删',
  '投稿页「作者声明」勾「含 AI 生成内容」：画面是 AI 写代码渲的，配乐、封面是 AI 生成的也照实勾',
  '分 P 变了改简介末句（如「改之前的版本放 P2 了」）',
];

const rel = (dataRoot: string, p: string) => path.relative(dataRoot, p).split(path.sep).join('/');

const writeAtomic = (file: string, text: string) => {
  const tmp = `${file}.写入中-${process.pid}`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
};

/** 先把能查的都查完（交付对不上、封面尺寸、上一版、夹名撞了），一样不过就报错、什么都不建；dryRun 只打计划 */
export const createReleaseFolder = async (o: NewReleaseInput, deps: NewReleaseDeps) => {
  if (!isValidTopic(o.name)) throw new Error(`「${o.name}」不能当文件夹名（不能有 <>:"/\\|?* 和控制字符，不以点或空格开头结尾）`);
  const manifest = deps.readManifest(o.deliveryDir);
  if (manifest.work !== o.work) throw new Error(`交付 ${o.deliveryDir} 是作品「${manifest.work}」的，不是「${o.work}」`);
  const film = path.join(o.deliveryDir, manifest.file.film);
  if (!fs.existsSync(film)) throw new Error(`交付里没有成片 ${film}`);

  if (!fs.existsSync(o.cover)) throw new Error(`封面 ${o.cover} 不存在`);
  const coverExt = path.extname(o.cover);
  if (!coverExts.includes(coverExt.toLowerCase())) throw new Error(`封面要 png 或 jpg：${o.cover}`);
  const coverDim = deps.probeImage(o.cover);
  if (coverDim.width !== coverSize.width || coverDim.height !== coverSize.height) {
    throw new Error(`封面 ${o.cover} 是 ${coverDim.width}×${coverDim.height}，要 B 站 16:9 的 ${coverSize.width}×${coverSize.height}（不替你缩放、裁切：比例或构图会变，先自己出好这张）`);
  }

  const root = releaseRoot(o.dataRoot, o.work);
  const previous = latestReleaseFolder(root, o.now);
  const blurbSource = o.blurb ?? (previous ? path.join(root, previous, blurbFileName) : null);
  if (!blurbSource) throw new Error(`发布/${o.work}/ 下还没有发布夹，没有上一版的 ${blurbFileName} 可照搬：第一次发布用 --blurb <文件> 给`);
  if (!fs.existsSync(blurbSource)) throw new Error(`${blurbSource} 不存在${o.blurb ? '' : `（上一版 ${previous} 没有 ${blurbFileName}，用 --blurb 给）`}`);

  const check = await deps.checkDelivery(manifest);
  for (const n of check.notes) deps.log(`  注意：${n}`);
  if (check.problems.length) throw new Error(`交付 ${rel(o.dataRoot, o.deliveryDir)} 和这份代码对不上，不放进发布：\n  ${check.problems.join('\n  ')}\n要发就先照现在的代码重出交付（anim film …），或者换回出交付那份代码`);

  const probe = deps.probeVideo(film);
  if (probe.frameCount !== manifest.totalFrameCount) throw new Error(`成片 ${film} 有 ${probe.frameCount} 帧，manifest 记的是 ${manifest.totalFrameCount} 帧：文件被换过或没写完`);
  const fps = probe.fps ?? manifest.fps;

  const folderName = `${utcMonthDayTime(o.now)}-${o.name}`;
  const dir = path.join(root, folderName);
  if (fs.existsSync(dir)) throw new Error(`${dir} 已经有了：一次一夹，不覆盖（过一分钟再开，或换一句话）`);
  const filmFile = filmFileName(fps, probe.width, probe.height);
  const coverFile = coverFileName(coverExt);
  const code = deps.codeState();
  const reusedCount = check.verdicts.filter((v) => v.state === '认指纹沿用').length;
  const segCount = new Set(check.verdicts.map((v) => v.key)).size;
  const entry = buildEntry({
    folderName,
    deliveryFilm: rel(o.dataRoot, film),
    filmFile,
    durationSec: manifest.durationSec,
    frameCount: probe.frameCount,
    width: probe.width,
    height: probe.height,
    fps,
    loudness: manifest.loudness,
    code,
    deliveryCode: manifest.code,
    cutFile: manifest.cut?.file,
    segCount,
    reusedCount,
    coverFile,
    coverSource: o.cover,
    blurb: o.blurb ? { file: o.blurb } : { previous: previous! },
    previous,
    date: utcMonthDayTime(o.now).replace(/^(\d\d)(\d\d)-.*/, '$1-$2'),
  });

  const logPath = path.join(root, releaseLogName);
  deps.log(`交付核对：${segCount} 段的画面指纹和这份代码现算的一致${reusedCount ? `（${reusedCount} 段是 anim reuse 认下的沿用）` : ''}${check.cut ? `，剪辑表 ${check.cut.file} 和出交付时一字不差` : ''}`);
  deps.log(`${o.dryRun ? '预演：会开' : '开'} ${rel(o.dataRoot, dir)}/`);
  deps.log(`  ${filmFile} ← ${rel(o.dataRoot, film)}（克隆）`);
  deps.log(`  ${coverFile} ← ${o.cover}`);
  deps.log(`  ${blurbFileName} ← ${o.blurb ?? `上一版 ${previous}（照搬，一字不动）`}`);
  deps.log(`  ${rel(o.dataRoot, logPath)}：最前插「## ${folderName}（最新）」${previous ? `，「${previous}」去掉「最新」` : '（新建）'}`);
  if (!code) deps.log('  注意：不在 git 里，00-说明 记不了代码提交');
  else if (code.dirty) deps.log('  注意：工作区有没提交的改动，00-说明 记的提交和交付核对用的代码不完全一样');
  const materials = deps.materials(check.assetIds ?? [], fs.readFileSync(blurbSource, 'utf8'));
  if (materials.length) deps.log(`\n这一版用了这些别人的东西，简介里照这个署名：\n${materials.map((m) => `  - ${m}`).join('\n')}`);
  if (o.dryRun) return { dir, folderName, entry, created: false };

  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(dir);
  try {
    const how = deps.clone(film, path.join(dir, filmFile));
    if (how !== '克隆') deps.log(`  注意：成片没克隆成，用的是${how}`);
    deps.clone(o.cover, path.join(dir, coverFile));
    fs.copyFileSync(blurbSource, path.join(dir, blurbFileName), fs.constants.COPYFILE_EXCL);
  } catch (e) {
    // 放了一半的夹不留：一次一夹，留着的半截会被当成上一版
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  }
  writeAtomic(logPath, insertEntry(fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : null, o.work, entry));
  deps.log(`\n开好了：${dir}`);
  deps.log(`00-说明 这一条里的「（待填）」要人填：内容、用户原话、封面画面和做法、比上一版改了什么`);
  deps.log('\n投稿前提醒用户：');
  for (const r of submitReminders) deps.log(`  - ${r}`);
  const leftovers = leftoverDeliveries(o.dataRoot, o.work, fs.readFileSync(logPath, 'utf8'));
  if (leftovers.length) deps.log(`\n交付里还有 ${leftovers.length} 份没发布过的成片，共 ${(leftovers.reduce((n, d) => n + d.size, 0) / 1e9).toFixed(1)} GB，清不清问用户：\n${leftovers.map((d) => `  - ${d.name}（${(d.size / 1e6).toFixed(0)} MB）`).join('\n')}`);
  deps.log('\n本机发布已完成。本命令未执行推送或上传。');
  return { dir, folderName, entry, created: true };
};
