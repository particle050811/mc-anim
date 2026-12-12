// image-flow 的提示词和命令行必须来自同一份源码。目录链接让已有 worktree 也能跟上源仓库更新，包括不进 Git 的 lib/headless.cjs。
// 旧检出可能仍有手工拷贝，doctor 报出差异供迁移前核对，不覆盖本地内容。
import fs from 'node:fs';
import path from 'node:path';
import { commandLineText, localShell, type ShellKind } from './命令文本.ts';
import { config, isWindows } from './配置.ts';

/** 技能名 → 源目录。image-flow 取 anim voice 用的那份：配置 image_flow 的 imgflow.mjs 所在目录（默认 ~/Developer/personal/image-flow/skills/image-flow） */
export const skillSources = (): Record<string, string> => ({ 'image-flow': path.dirname(config('image_flow')) });

const skillsDir = (checkout: string) => path.join(checkout, '.claude', 'skills');

/** 目录下的文件（相对路径、正斜杠）；.DS_Store 是 Finder 留的，不算 */
const filesUnder = (dir: string): string[] =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name !== '.DS_Store')
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .sort();

/** 两个目录逐个文件比字节：只在 a、只在 b、两边都有但不一样的 */
export const diffDirs = (a: string, b: string) => {
  const inA = filesUnder(a), inB = new Set(filesUnder(b));
  const setA = new Set(inA);
  return {
    onlyA: inA.filter((f) => !inB.has(f)),
    onlyB: [...inB].filter((f) => !setA.has(f)),
    changed: inA.filter((f) => inB.has(f) && !fs.readFileSync(path.join(a, f)).equals(fs.readFileSync(path.join(b, f)))),
  };
};

const linkCommand = (source: string, dest: string, shell: ShellKind) =>
  commandLineText(shell === 'windows' ? ['cmd', '/c', 'mklink', '/J', dest, source] : ['ln', '-s', source, dest], shell);

/** 新检出已有的技能不覆盖。外部技能直连源目录，没装源仓库时仍可用主检出里的旧副本。 */
export const carrySkills = (mainDir: string, targetDir: string, sources: Record<string, string> = skillSources()): string[] => {
  const carried: string[] = [];
  const from = skillsDir(mainDir), to = skillsDir(targetDir);
  if (fs.existsSync(from)) {
    for (const name of fs.readdirSync(from)) {
      const entry = path.join(from, name);
      if (sources[name] && (fs.existsSync(sources[name]) || fs.lstatSync(entry).isSymbolicLink())) continue;
      if (fs.lstatSync(path.join(to, name), { throwIfNoEntry: false })) continue;
      fs.cpSync(entry, path.join(to, name), { recursive: true });
      carried.push(path.join('.claude', 'skills', name));
    }
  }
  for (const [name, source] of Object.entries(sources)) {
    const dest = path.join(to, name);
    if (!fs.statSync(source, { throwIfNoEntry: false })?.isDirectory() || fs.lstatSync(dest, { throwIfNoEntry: false })) continue;
    fs.mkdirSync(to, { recursive: true });
    // Windows 用目录联接，不要求管理员权限。
    fs.symlinkSync(path.resolve(source), dest, isWindows ? 'junction' : 'dir');
    carried.push(`${path.join('.claude', 'skills', name)}（链接到 ${source}）`);
  }
  return carried;
};

export const skillChecks = (checkout: string, sources: Record<string, string> = skillSources(), shell: ShellKind = localShell()) =>
  Object.entries(sources).flatMap(([name, source]): { name: string; ok: boolean; note: string }[] => {
    const dest = path.join(skillsDir(checkout), name);
    // lstat 识别断链，不能把它当成空位再建一次链接。
    const entry = fs.lstatSync(dest, { throwIfNoEntry: false });
    if (!fs.statSync(source, { throwIfNoEntry: false })?.isDirectory()) {
      if (!entry) return [];
      return [{ name, ok: false, note: `源目录 ${source} 不在，请用 anim env 核对 image_flow` }];
    }
    if (entry && fs.existsSync(dest) && fs.realpathSync(dest) === fs.realpathSync(source)) {
      return [{ name, ok: true, note: `直接使用源目录 ${source}` }];
    }
    const command = linkCommand(source, dest, shell);
    if (!entry) return [{ name, ok: false, note: `缺少技能链接，可运行 ${command}` }];
    if (!entry.isDirectory()) {
      const reason = entry.isSymbolicLink() ? `链接指向 ${fs.readlinkSync(dest)}` : '同名文件占位';
      return [{ name, ok: false, note: `${reason}，先移走 ${dest}，再运行 ${command}` }];
    }
    const d = diffDirs(source, dest);
    const files = [...d.changed, ...d.onlyA, ...d.onlyB];
    const status = files.length
      ? `内容不同 ${d.changed.length} 个、源里多 ${d.onlyA.length} 个、拷贝里多 ${d.onlyB.length} 个（${files.slice(0, 5).join('、')}${files.length > 5 ? '…' : ''}）`
      : '当前与源目录一致';
    return [{ name, ok: !files.length, note: `独立拷贝，${status}。如需跟随源目录更新，核对并移走 ${dest} 后运行 ${command}` }];
  });
