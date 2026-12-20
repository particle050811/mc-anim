// 发布记录 发布/<作品>/00-说明.md：一版一条「## <夹名>」，最新的写最前、标「（最新）」（用户 11-03 定），只改文本、不碰别的条目。
// 现有三部的记录写法不全一样（应力转动是「- 代码：」，亚波伦不放水、把回忆拼好给你是「  - 代码：」「- **GitHub**：」），读的地方两种都认。
export const releaseLogName = '00-说明.md';
/** 留给人填的空位；release upload 预演数它 */
export const placeholder = '（待填）';
const latestMark = '（最新）';

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const headingOf = (folderName: string) => new RegExp(`^## ${escapeRegExp(folderName)}(?:${latestMark})?\\s*$`);

/** 第一次发布时新建的记录开头（照应力转动那份） */
export const newLogHeader = (work: string) =>
  `# ${work} 发布记录\n\n一次发布一个夹，夹名是放进去那一刻的 UTC 时间加一句话，不编 V1、V2，旧的不删（用户 11-02 定）。最新的写最前（用户 11-03 定）。只留真发出去的版本。\n`;

/** 插一条新的到最前（第一个「## 」前面），别的标题去掉「（最新）」；没有记录就先写开头 */
export const insertEntry = (logText: string | null, work: string, entry: string): string => {
  const lines = (logText ?? newLogHeader(work)).split('\n').map((l) => (l.startsWith('## ') ? l.replace(latestMark, '') : l));
  const entryLines = entry.replace(/\n+$/, '').split('\n');
  const first = lines.findIndex((l) => l.startsWith('## '));
  if (first < 0) {
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    return [...lines, '', ...entryLines, ''].join('\n');
  }
  return [...lines.slice(0, first), ...entryLines, '', ...lines.slice(first)].join('\n');
};

/** 这个夹那一条的行号范围 [起, 止)：起是标题行；没有返回 null */
export const findEntry = (logText: string, folderName: string): { start: number; end: number; lines: string[] } | null => {
  const lines = logText.split('\n');
  const start = lines.findIndex((l) => headingOf(folderName).test(l));
  if (start < 0) return null;
  const next = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return { start, end: next < 0 ? lines.length : next, lines };
};

export const entryText = (logText: string, folderName: string): string | null => {
  const e = findEntry(logText, folderName);
  return e ? e.lines.slice(e.start, e.end).join('\n') : null;
};

/** 这一条「代码」那行里第一个反引号里的提交号（「- 代码：main `b877ea5d`」「  - 代码 main `5929f12`」都认） */
export const entryCommit = (entry: string): string | null => {
  const line = entry.split('\n').find((l) => /^\s*-\s*(?:\*\*)?代码(?:\*\*)?[：:\s]/.test(l));
  return line ? (/`([0-9a-f]{7,40})`/.exec(line)?.[1] ?? null) : null;
};

export const countPlaceholders = (entry: string) => entry.split(placeholder).length - 1;

// 2026-12-13 本机发布独立完成，后续有 GitHub 留存时再替换该状态，兼容旧的「还没挂」记录。
const localStatus = '本机发布，未上传。';
const githubLine = /^(\s*-\s*)(\*\*GitHub\*\*|GitHub 留存)：(.*)$/;

/** 传完以后把 Release 地址写进这一条：「GitHub 留存」那行清除本地状态、接上 sentence；没有这行就在条末加一行 */
export const setGithubLine = (logText: string, folderName: string, sentence: string): string => {
  const e = findEntry(logText, folderName);
  if (!e) throw new Error(`${releaseLogName} 里没有「## ${folderName}」这一条`);
  const lines = [...e.lines];
  const at = lines.findIndex((l, i) => i > e.start && i < e.end && githubLine.test(l));
  if (at >= 0) {
    const [, prefix, label, rest] = githubLine.exec(lines[at]!)!;
    const kept = rest!.replace(localStatus, '').replace(/[^。]*还没挂[^。]*。?/g, '').trim();
    lines[at] = `${prefix}${label}：${kept ? `${kept}${/[。）)]$/.test(kept) ? '' : '。'}` : ''}${sentence}`;
  } else {
    let last = e.end;
    while (last > e.start + 1 && lines[last - 1] === '') last--;
    lines.splice(last, 0, `- GitHub 留存：${sentence}`);
  }
  return lines.join('\n');
};

export type EntryFacts = {
  folderName: string;
  /** 相对数据根 */
  deliveryFilm: string;
  filmFile: string;
  durationSec: number;
  frameCount: number;
  width: number;
  height: number;
  fps: number;
  loudness?: { filmLufs?: number; truePeakDbtp?: number };
  code: { commit: string; branch: string | null; subject: string; dirty: boolean } | null;
  deliveryCode: { commit: string; dirty: boolean } | null;
  cutFile?: string;
  segCount: number;
  reusedCount: number;
  coverFile: string;
  coverSource: string;
  blurb: { previous: string } | { file: string };
  previous: string | null;
  /** UTC 月-日，用户原话那行的日期 */
  date: string;
};

const signed = (x: number) => (x < 0 ? `−${Math.abs(x).toFixed(1)}` : x.toFixed(1));
const shortSha = (s: string) => s.slice(0, 8);
/** 提交说明很长（合并提交一句写完整件事）：取第一个冒号前那截，太长截断 */
export const shortSubject = (subject: string) => {
  const head = subject.split(/[：:]/)[0]!.trim();
  return head.length <= 40 ? head : `${head.slice(0, 40)}…`;
};

/** release new 写的那一条；内容、用户原话、封面怎么来的、比上一版改了什么留空位 */
export const buildEntry = (f: EntryFacts): string => {
  const sound = [f.loudness?.filmLufs !== undefined ? `${signed(f.loudness.filmLufs)} LUFS` : null, f.loudness?.truePeakDbtp !== undefined ? `真峰值 ${signed(f.loudness.truePeakDbtp)} dBTP` : null].filter(Boolean).join('，');
  const film = `- 成片：交付 \`${f.deliveryFilm}\` 原样克隆成 \`${f.filmFile}\`。${Number(f.durationSec.toFixed(2))} 秒，${f.frameCount} 帧，${f.width}×${f.height} ${f.fps} 帧${sound ? `，${sound}` : ''}。`;
  const codeHead = f.code ? `${f.code.branch && f.code.branch !== 'HEAD' ? `${f.code.branch} ` : ''}\`${shortSha(f.code.commit)}\`（${shortSubject(f.code.subject)}）${f.code.dirty ? '，工作区有没提交的改动' : ''}` : '不在 git 里';
  const deliveryCode = !f.deliveryCode
    ? '交付 manifest 没记提交'
    : f.code && f.deliveryCode.commit === f.code.commit
      ? `交付也是这个提交出的${f.deliveryCode.dirty ? '（出的时候有没提交的改动）' : ''}`
      : `交付 manifest 记的是 \`${shortSha(f.deliveryCode.commit)}\`${f.deliveryCode.dirty ? '（有没提交的改动）' : ''}`;
  const segs = `交付里 ${f.segCount} 段的画面指纹和这份代码现算的一致${f.reusedCount ? `（其中 ${f.reusedCount} 段是 anim reuse 认下的沿用）` : ''}`;
  const code = `- 代码：${codeHead}；${deliveryCode}。${f.cutFile ? `剪辑表 \`${f.cutFile}\`，和出交付时一字不差。` : ''}${segs}。`;
  const blurb = 'previous' in f.blurb ? `- 标题和简介：照搬上一版 \`${f.blurb.previous}\`，一字没动。` : `- 标题和简介：用的是 \`${f.blurb.file}\`。`;
  return [
    `## ${f.folderName}${latestMark}`,
    '',
    `- 内容：${placeholder}`,
    film,
    code,
    `- 用户原话（${f.date}）：${placeholder}`,
    `- 封面：\`${f.coverFile}\`，拷自 \`${f.coverSource}\`。画面和做法：${placeholder}`,
    blurb,
    `- 比上一版改了什么：${f.previous ? placeholder : '第一次发布，没有上一版。'}`,
    `- GitHub 留存：${localStatus}`,
  ].join('\n');
};
