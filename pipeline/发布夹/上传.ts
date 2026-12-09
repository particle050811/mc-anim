// anim release upload <发布夹>：把一个发布夹整个打成 tar 挂 GitHub Release 留存（用户 11-03「打包放到 GitHub 上留存」，做法见项目记忆 协作/release-folder.md「GitHub 留存」）。
// 默认只预演：算 tag、标题、target、说明（每个文件的 sha256），查 Release 撞没撞名、提交推没推、check assets --release；--apply 才打包、建 Release、传附件，
// 传完核 gh release view 的 digest 和本地 tar 一致，再把地址写进 00-说明 那一条。建 Release、推送这类对外的事每次要用户点头（用户 11-03 定），命令只管照做。
// gh、git、tar 都从 deps 进来，测试换成假的、不碰真 GitHub。
import fs from 'node:fs';
import path from 'node:path';
import { attachmentLimitBytes, type ReleaseManifest } from '../分发/发布.ts';
import { blurbFileName } from './开夹.ts';
import { countPlaceholders, entryCommit, entryText, releaseLogName, setGithubLine, shortSubject } from './说明.ts';

export type Captured = { exitCode: number | null; stdout: string; stderr: string };
export type UploadDeps = {
  /** 跑完拿输出、不抛（git、gh 的查询） */
  capture: (cmd: readonly string[]) => Captured;
  /** 跑、失败抛（tar、gh release create） */
  run: (cmd: readonly string[], env?: Record<string, string>) => Promise<void>;
  sha256: (file: string) => Promise<string>;
  /** 这部作品的 check assets --release：发布锁和代码对不对得上、assets Release 上附件齐不齐 */
  assetCheck: (work: string) => Promise<{ violations: string[]; infos: string[] }>;
  probeVideo: (file: string) => { width: number; height: number; fps: number | null; frameCount: number };
  log: (line: string) => void;
};

export type UploadInput = {
  /** 发布夹（绝对路径），在 <数据根>/发布/<作品>/ 下 */
  folder: string;
  work: string;
  dataRoot: string;
  releaseManifest: ReleaseManifest;
  /** 人写的内容摘要，放进 Release 说明最前 */
  notesFile?: string;
  /** 不给就取 00-说明 这一条「代码」那行的提交 */
  commit?: string;
  /** 这份代码的 HEAD（核 check assets 查的是不是这一版的代码） */
  head: string | null;
  inMainCheckout: boolean;
};

export type FileSum = { name: string; size: number; sha256: string };
export type UploadPlan = {
  work: string;
  folder: string;
  folderName: string;
  repo: string;
  tag: string;
  title: string;
  tarName: string;
  tarPath: string;
  notesPath: string;
  notes: string;
  files: FileSum[];
  commit: string | null;
  target: string;
  tarCommand: string[];
  tarEnv: Record<string, string>;
  createCommand: string[];
  /** 打勾的检查 */
  passed: string[];
  warnings: string[];
  /** 有一条就不许 --apply */
  blockers: string[];
};

const folderPattern = /^(\d{4}-\d{4})-(.+)$/;
/** tar 时排除的（Finder 留的） */
const excluded = '.DS_Store';
/** 打包、写说明的暂存地方：<数据根>/run/暂存/成片发布/（cache gc 不管 run/暂存/ 下这一格，传完核完就删） */
export const stagingDir = (dataRoot: string) => path.join(dataRoot, 'run', '暂存', '成片发布');

/** 打包命令：Mac 的 bsdtar 不带 ._ 文件和扩展属性文件（--no-mac-metadata、COPYFILE_DISABLE），夹本身是 tar 里的顶层目录（同以前挂的几版） */
export const tarCommand = (tarPath: string, parentDir: string, folderName: string, platform = process.platform) => ({
  cmd: ['tar', ...(platform === 'darwin' ? ['--no-mac-metadata'] : []), '--exclude', excluded, '-cf', tarPath, '-C', parentDir, folderName],
  env: { COPYFILE_DISABLE: '1' },
});

const listFiles = (dir: string) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.name !== excluded)
    .map((d) => d.name)
    .sort();

const mb = (n: number) => (n < 1e6 ? `${(n / 1e3).toFixed(1)} KB` : `${(n / 1e6).toFixed(1)} MB`);

/** 夹里有哪几样（说明第一句用） */
const contentKinds = (names: readonly string[]) => {
  const kinds = [names.some((n) => n.startsWith('成片')) ? '成片' : null, names.filter((n) => n.includes('封面')).length > 1 ? `${names.filter((n) => n.includes('封面')).length} 张封面` : names.some((n) => n.includes('封面')) ? '封面' : null, names.includes(blurbFileName) ? '标题和简介' : null].filter(Boolean);
  return kinds.length ? kinds.join('、') : '整个夹';
};

export const releaseNotes = (o: { work: string; folderName: string; summary: string | null; film: { name: string; width: number; height: number; fps: number; frameCount: number } | null; commit: string | null; subject: string | null; target: string; files: readonly FileSum[] }) => {
  const sentence = folderPattern.exec(o.folderName)?.[2] ?? o.folderName;
  const lines = [`《${o.work}》${sentence}：${contentKinds(o.files.map((f) => f.name))}打成一个 tar 留存。`, ''];
  if (o.summary?.trim()) lines.push(o.summary.trim(), '');
  if (o.film) lines.push(`- 成片：${Number(o.film.fps.toFixed(3))} 帧，${o.film.width}×${o.film.height}，${Number((o.film.frameCount / o.film.fps).toFixed(2))} 秒（${o.film.frameCount} 帧）。`);
  if (o.commit) lines.push(`- 成片对应的代码是 ${o.commit}${o.subject ? `（${shortSubject(o.subject)}）` : ''}${o.target === o.commit ? '' : `；这个提交 GitHub 上还没有，tag 先挂在 ${o.target}`}。`);
  lines.push(`- 发布记录在数据根 \`发布/${o.work}/${releaseLogName}\` 的「${o.folderName}」一条。`, '', '文件 sha256：', '```', ...o.files.map((f) => `${f.sha256}  ${f.name}`), '```', '');
  return lines.join('\n');
};

/** 只读：算要做什么、能不能做 */
export const planUpload = async (o: UploadInput, deps: UploadDeps): Promise<UploadPlan> => {
  const passed: string[] = [];
  const warnings: string[] = [];
  const blockers: string[] = [];
  const folderName = path.basename(o.folder);
  const parent = path.dirname(o.folder);
  const repo = o.releaseManifest.repo;
  if (!fs.existsSync(o.folder) || !fs.statSync(o.folder).isDirectory()) throw new Error(`发布夹 ${o.folder} 不存在`);
  if (path.resolve(parent) !== path.resolve(o.dataRoot, '发布', o.work)) blockers.push(`${o.folder} 不在 发布/${o.work}/ 下`);
  const stamp = folderPattern.exec(folderName)?.[1];
  if (!stamp) blockers.push(`夹名 ${folderName} 不是「<UTC 月日-时分>-<一句话>」`);
  const filmTag = o.releaseManifest.filmTag;
  if (!filmTag) blockers.push(`作品/${o.work}/随发布.toml 没写 "filmTag"（成片 Release 的 tag 前缀）`);
  const tag = `${filmTag ?? 'film-?'}-${stamp ?? '?'}`;
  const tarName = `${tag}.tar`;
  const staging = stagingDir(o.dataRoot);

  // 夹里的东西
  const names = listFiles(o.folder);
  const subdirs = names.filter((n) => fs.statSync(path.join(o.folder, n)).isDirectory());
  if (subdirs.length) warnings.push(`夹里有子目录 ${subdirs.join('、')}：发布夹一层平铺，会一起打进 tar`);
  const fileNames = names.filter((n) => !subdirs.includes(n));
  const filmName = fileNames.find((n) => /^成片-.*\.mp4$/.test(n));
  if (!filmName) blockers.push('夹里没有 成片-*.mp4');
  if (!fileNames.some((n) => /封面.*\.(png|jpe?g)$/i.test(n))) blockers.push('夹里没有封面图');
  if (!fileNames.includes(blurbFileName)) blockers.push(`夹里没有 ${blurbFileName}`);
  if (fs.existsSync(path.join(o.folder, excluded))) passed.push(`${excluded} 不打进去（--exclude）`);
  const files: FileSum[] = [];
  for (const n of fileNames) files.push({ name: n, size: fs.statSync(path.join(o.folder, n)).size, sha256: await deps.sha256(path.join(o.folder, n)) });
  const total = files.reduce((s, f) => s + f.size, 0);
  if (total >= attachmentLimitBytes * 0.99) blockers.push(`夹里一共 ${mb(total)}，打成 tar 超过 GitHub 附件上限 2 GiB（要分卷，还没做）`);
  const film = filmName ? { name: filmName, ...deps.probeVideo(path.join(o.folder, filmName)) } : null;
  const filmFacts = film && film.fps ? { ...film, fps: film.fps } : null;

  // 00-说明 这一条
  const logPath = path.join(parent, releaseLogName);
  const entry = fs.existsSync(logPath) ? entryText(fs.readFileSync(logPath, 'utf8'), folderName) : null;
  if (!entry) blockers.push(`${releaseLogName} 里没有「## ${folderName}」这一条（Release 地址要写进去；anim release new 开的夹会有）`);
  else {
    passed.push(`${releaseLogName} 有「${folderName}」这一条`);
    const holes = countPlaceholders(entry);
    if (holes) warnings.push(`${releaseLogName} 这一条还有 ${holes} 处「（待填）」没填`);
    if (/github\.com\/[^\s]+\/releases\/tag\//.test(entry)) blockers.push(`${releaseLogName} 这一条已经写了 Release 地址：挂过了`);
  }

  // 提交和 target：短 sha 建 tag 会 422，没推送的提交 GitHub 上没有，挂 main
  const rawCommit = o.commit ?? (entry ? entryCommit(entry) : null);
  let commit: string | null = null;
  let subject: string | null = null;
  let target = 'main';
  if (!rawCommit) blockers.push(`认不出这一版的代码提交：${releaseLogName} 这一条「代码」那行没有提交号，用 --commit <提交> 给`);
  else {
    const r = deps.capture(['git', 'rev-parse', '--verify', '--quiet', `${rawCommit}^{commit}`]);
    if (r.exitCode !== 0) blockers.push(`本地认不出提交 ${rawCommit}（推送前改写过历史？），用 --commit <提交> 给实际的`);
    else {
      commit = r.stdout.trim();
      subject = deps.capture(['git', 'log', '-1', '--format=%s', commit]).stdout.trim() || null;
      const onGithub = deps.capture(['gh', 'api', `repos/${repo}/commits/${commit}`, '--jq', '.sha']);
      if (onGithub.exitCode === 0 && onGithub.stdout.trim() === commit) {
        target = commit;
        passed.push(`提交 ${commit.slice(0, 8)} GitHub 上有，tag 挂在它上面`);
      } else if (/No commit found|HTTP 422|HTTP 404/.test(onGithub.stderr + onGithub.stdout)) {
        warnings.push(`提交 ${commit.slice(0, 8)} GitHub 上还没有（没推送，或推送前改写过历史）：tag 先挂 main，说明里写实际的提交。要挂在它上面就先推送（推送每次先问用户，推送前 anim check --all-works --release）`);
      } else blockers.push(`查不了 GitHub 上有没有提交 ${commit.slice(0, 8)}（gh 装了、登录了吗）：${(onGithub.stderr || onGithub.stdout).trim().split('\n')[0]}`);
    }
  }
  if (commit && o.head && o.head !== commit) warnings.push(`本检出 HEAD 是 ${o.head.slice(0, 8)}，不是这一版的 ${commit.slice(0, 8)}：check assets --release 查的是 HEAD 的代码`);

  // Release 撞没撞名
  if (filmTag && stamp) {
    const existing = deps.capture(['gh', 'release', 'view', tag, '--repo', repo, '--json', 'url', '--jq', '.url']);
    if (existing.exitCode === 0) blockers.push(`Release ${tag} 已经有了：${existing.stdout.trim()}`);
    else if (/release not found/i.test(existing.stderr)) passed.push(`Release ${tag} 还没有`);
    else blockers.push(`查不了 Release ${tag}（gh 装了、登录了吗）：${existing.stderr.trim().split('\n')[0]}`);
  }

  // 发布前那套：发布锁和代码对得上、assets Release 上附件齐（.agents/memory/决策/0006「只在发布时卡」）
  const assets = await deps.assetCheck(o.work);
  if (assets.violations.length) for (const v of assets.violations) blockers.push(`check assets --release（${o.work}）：${v}`);
  else passed.push(`check assets --release（${o.work}）：${assets.infos.filter((x) => x.startsWith('随发布')).join('；') || '通过'}`);
  if (!o.inMainCheckout) warnings.push('在 worktree 里跑：查的是这份 worktree 的代码，发布要在主检出 main 上跑');

  const summary = o.notesFile ? fs.readFileSync(o.notesFile, 'utf8') : null;
  if (!o.notesFile) warnings.push('没给 --notes：Release 说明里只有成片、提交和 sha256；以前几版都写了几句内容和比上一版改了什么（不放用户原话，仓库是公开的）');
  const notes = releaseNotes({ work: o.work, folderName, summary, film: filmFacts, commit, subject, target, files });
  const tarPath = path.join(staging, tarName);
  const notesPath = path.join(staging, `${tag}.说明.md`);
  const t = tarCommand(tarPath, parent, folderName);
  const title = `${o.work} · ${folderName}`;
  const createCommand = ['gh', 'release', 'create', tag, tarPath, '--repo', repo, '--title', title, '--notes-file', notesPath, '--target', target, '--latest=false'];
  return { work: o.work, folder: o.folder, folderName, repo, tag, title, tarName, tarPath, notesPath, notes, files, commit, target, tarCommand: t.cmd, tarEnv: t.env, createCommand, passed, warnings, blockers };
};

const shellWord = (s: string) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
const commandText = (cmd: readonly string[], env: Record<string, string> = {}) => [...Object.entries(env).map(([k, v]) => `${k}=${v}`), ...cmd.map(shellWord)].join(' ');

export const formatPlan = (p: UploadPlan, apply: boolean): string[] => [
  `发布夹：${p.folder}（${p.work}）`,
  apply ? '照下面做：' : '预演（不打包、不建 Release、不传附件；照做要加 --apply，建 Release 每次先问用户）：',
  '',
  `  tag      ${p.tag}`,
  `  标题     ${p.title}`,
  `  仓库     ${p.repo}`,
  `  target   ${p.target}${p.commit && p.target !== p.commit ? `（这一版的提交 ${p.commit} GitHub 上还没有）` : ''}`,
  '  Latest   不设（--latest=false，Latest 留给 assets-v1）',
  `  附件     ${p.tarName}（文件名只用 ASCII；打在 ${p.tarPath}，传完核完删）`,
  `  打包     ${commandText(p.tarCommand, p.tarEnv)}`,
  `  建       ${commandText(p.createCommand)}`,
  `  文件     ${p.files.length} 个，共 ${mb(p.files.reduce((s, f) => s + f.size, 0))}：`,
  ...p.files.map((f) => `    ${f.sha256}  ${f.name}（${mb(f.size)}）`),
  '',
  '检查：',
  ...p.passed.map((x) => `  ✓ ${x}`),
  ...p.warnings.map((x) => `  ! ${x}`),
  ...p.blockers.map((x) => `  ✗ ${x}`),
  '',
  'Release 说明：',
  ...p.notes.trimEnd().split('\n').map((l) => `  | ${l}`),
  '',
  ...(apply
    ? []
    : [
        '--apply 依次做：打 tar、算 sha256 → gh release create（带附件）→ gh release view 核附件 digest 和本地一致 → Release 地址写进 00-说明 这一条 → 删本地 tar',
        '这条命令不做的（每次先问用户）：anim assets pack --upload、推送 main（推送前 anim check --all-works --release）',
        p.blockers.length ? `\n有 ${p.blockers.length} 处 ✗，--apply 会拒绝` : '',
      ]),
];

/** --apply：打包、建 Release、核 digest、写回 00-说明；任何一步不过就抛，00-说明 只在核对过以后才改 */
export const applyUpload = async (p: UploadPlan, deps: UploadDeps): Promise<{ url: string; tarSha256: string }> => {
  if (p.blockers.length) throw new Error(`有 ${p.blockers.length} 处过不了，不建 Release：\n  ${p.blockers.join('\n  ')}`);
  fs.mkdirSync(path.dirname(p.tarPath), { recursive: true });
  fs.rmSync(p.tarPath, { force: true });
  fs.writeFileSync(p.notesPath, p.notes, 'utf8');
  deps.log(`打 ${p.tarName}`);
  await deps.run(p.tarCommand, p.tarEnv);
  const size = fs.statSync(p.tarPath).size;
  if (size >= attachmentLimitBytes) throw new Error(`${p.tarPath} 有 ${mb(size)}，超过 GitHub 附件上限 2 GiB`);
  const tarSha256 = await deps.sha256(p.tarPath);
  deps.log(`  ${mb(size)}，sha256 ${tarSha256}`);
  deps.log(`建 Release ${p.tag}、传附件`);
  await deps.run(p.createCommand);
  const view = deps.capture(['gh', 'release', 'view', p.tag, '--repo', p.repo, '--json', 'url,assets']);
  if (view.exitCode !== 0) throw new Error(`建完查不到 Release ${p.tag}：${view.stderr.trim()}（00-说明 没改；去 GitHub 看建了一半没有）`);
  const info = JSON.parse(view.stdout) as { url: string; assets: { name: string; size: number; digest?: string | null }[] };
  const asset = info.assets.find((a) => a.name === p.tarName);
  if (!asset) throw new Error(`Release ${p.tag} 上没有附件 ${p.tarName}（有 ${info.assets.map((a) => a.name).join('、') || '无'}）：00-说明 没改，本地 tar 留在 ${p.tarPath}`);
  if (asset.digest !== `sha256:${tarSha256}` || asset.size !== size) {
    throw new Error(`Release 上 ${p.tarName} 的 digest ${asset.digest ?? '（没给）'}、大小 ${asset.size}，本地是 sha256:${tarSha256}、${size}：对不上，00-说明 没改，本地 tar 留在 ${p.tarPath}`);
  }
  deps.log(`  核过：Release 上的 digest 和本地 tar 一致`);
  const logPath = path.join(path.dirname(p.folder), releaseLogName);
  const sentence = `${info.url} ，整个夹打成 \`${p.tarName}\`（sha256 \`${tarSha256}\`，和 Release 上的 digest 核过一致），${p.commit && p.target === p.commit ? `tag 挂在 \`${p.commit.slice(0, 8)}\`` : `tag 挂在 main${p.commit ? `（实际的提交 \`${p.commit.slice(0, 8)}\` GitHub 上还没有）` : ''}`}，不设 Latest。`;
  const tmp = `${logPath}.写入中-${process.pid}`;
  fs.writeFileSync(tmp, setGithubLine(fs.readFileSync(logPath, 'utf8'), p.folderName, sentence), 'utf8');
  fs.renameSync(tmp, logPath);
  deps.log(`  Release 地址写进 ${releaseLogName}「${p.folderName}」`);
  fs.rmSync(p.tarPath, { force: true });
  fs.rmSync(p.notesPath, { force: true });
  return { url: info.url, tarSha256 };
};
