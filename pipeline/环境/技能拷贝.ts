// .claude/skills 里不进 Git 的技能：wt new 带进新 worktree；从别的仓库拷来的（image-flow）直接从源仓库现拷，anim doctor 比对主检出那份和源仓库。
// 起因：12-05 基建梳理 4.3，主检出的 image-flow 拷贝停在 11-05，源仓库 11-30 改过，wt new 又照主检出那份旧的带进每个 worktree。
// 整个目录照盘上的拷、照盘上的比：源仓库里被忽略的构建产物（lib/headless.cjs 这类）技能跑起来也要用。
import fs from 'node:fs';
import path from 'node:path';
import { commandLineText, localShell, type ShellKind } from './命令文本.ts';
import { config } from './配置.ts';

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

/** 把拷贝照源目录整份同步的命令（打给人照抄）：rsync 带 --delete，Windows 用 robocopy /MIR */
export const syncCommandText = (source: string, copy: string, shell: ShellKind = localShell()) =>
  shell === 'windows' ? commandLineText(['robocopy', source, copy, '/MIR'], shell) : commandLineText(['rsync', '-a', '--delete', `${source}/`, `${copy}/`], shell);

/**
 * 给新 worktree 备 .claude/skills：主检出有、worktree 里没有的技能拷过去；有源目录的技能换成从源目录现拷的（源不在就照旧拷主检出那份）。
 * 返回带过去的（相对 worktree 的路径，从源目录拷的注明出处）
 */
export const carrySkills = (mainDir: string, targetDir: string, sources: Record<string, string> = skillSources()): string[] => {
  const carried: string[] = [];
  const from = skillsDir(mainDir), to = skillsDir(targetDir);
  const fromSource = Object.entries(sources).filter(([, source]) => fs.existsSync(source));
  const skip = new Set(fromSource.map(([name]) => name));
  if (fs.existsSync(from)) {
    for (const name of fs.readdirSync(from)) {
      if (skip.has(name) || fs.existsSync(path.join(to, name))) continue;
      fs.cpSync(path.join(from, name), path.join(to, name), { recursive: true });
      carried.push(path.join('.claude', 'skills', name));
    }
  }
  for (const [name, source] of fromSource) {
    fs.rmSync(path.join(to, name), { recursive: true, force: true });
    fs.cpSync(source, path.join(to, name), { recursive: true });
    carried.push(`${path.join('.claude', 'skills', name)}（从 ${source}）`);
  }
  return carried;
};

/** doctor 用：主检出里从源目录拷来的技能和源目录比，不一致给同步命令。两边都没有的不报 */
export const skillCopyChecks = (mainDir: string, sources: Record<string, string> = skillSources(), shell: ShellKind = localShell()) =>
  Object.entries(sources).flatMap(([name, source]): { name: string; ok: boolean; note: string }[] => {
    const copy = path.join(skillsDir(mainDir), name);
    const hasSource = fs.existsSync(source), hasCopy = fs.existsSync(copy);
    if (!hasSource && !hasCopy) return [];
    if (!hasSource) return [{ name, ok: false, note: `源目录 ${source} 不在，比不了主检出那份（anim env 看源目录从哪个配置来）` }];
    if (!hasCopy) return [{ name, ok: false, note: `主检出没有 ${copy}，要用就同步：${syncCommandText(source, copy, shell)}` }];
    const d = diffDirs(source, copy);
    const n = d.onlyA.length + d.onlyB.length + d.changed.length;
    if (!n) return [{ name, ok: true, note: `主检出那份和源目录 ${source} 一致` }];
    const sample = [...d.changed, ...d.onlyA, ...d.onlyB].slice(0, 5).join('、');
    return [{ name, ok: false, note: `主检出那份和源目录 ${source} 不一致（内容不同 ${d.changed.length} 个、源里多 ${d.onlyA.length} 个、拷贝里多 ${d.onlyB.length} 个：${sample}${n > 5 ? '…' : ''}），同步：${syncCommandText(source, copy, shell)}` }];
  });
