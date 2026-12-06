import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { draftKeepHours, executeDraftSweep, folderTime, parseDraftRefs, planDraftSweep, previewDraftRefs, sweepDraftsOnce, treeStat } from './草稿.ts';

const hourMs = 3600 * 1000;
const now = Date.UTC(2026, 11, 6, 12, 0);
const keepMs = draftKeepHours * hourMs;
const roots: string[] = [];
const tempRoot = () => {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-草稿-'));
  roots.push(r);
  return r;
};
afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});
/** 草稿夹名开头的 UTC 月日-时分 */
const stamp = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
};
/** 写一个文件，连它和上面各级目录（到 root 为止）的改动时间都拨到 t */
const writeAt = (root: string, rel: string, t: number, bytes = 10) => {
  const f = path.join(root, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, Buffer.alloc(bytes));
  for (let p = f; p.startsWith(root) && p !== root; p = path.dirname(p)) fs.utimesSync(p, new Date(t), new Date(t));
  return f;
};

describe('草稿夹名和引用', () => {
  it('夹名的月日时分按 UTC 算，跨年取去年', () => {
    const t = Date.UTC(2026, 10, 2, 14, 0);
    expect(folderTime('1102-1408-换歌', t)).toBe(Date.UTC(2026, 10, 2, 14, 8));
    expect(folderTime('1230-0100-年末', Date.UTC(2027, 0, 2))).toBe(Date.UTC(2026, 11, 30, 1, 0));
    expect(folderTime('换歌', t)).toBeNull();
    expect(folderTime('1340-0000-坏', t)).toBeNull();
    expect(folderTime('1204-工作-设身处地', t)).toBeNull();
  });

  it('引用取 run/草稿/ 后面那一段：绝对路径、相对写法、反斜杠都认；带序号的名字不和不带的混；占位符、只到根的不算', () => {
    const text = [
      '![甲](/Users/a/mc-anim-data/run/草稿/1204-1206-工作-边城现状基准/6-追进竖井-第0030帧.png)',
      '见 `run/草稿/1203-1350-工作-看片乙-尖啸环-2/`，另一份在 run\\草稿\\1203-1350-工作-看片乙-碎屑\\a.png。',
      '原图进 run/草稿/工作-<主题>-<分支>/，整个 run/草稿/ 不进预览',
      '（run/草稿/1205-0100-工作-句末），还有 run/草稿/1205-0200-工作-逗号, 和 run/草稿/工作-边城-俯视.png',
    ].join('\n');
    // 占位符截在 < 前，剩下的「工作-」对不上真的夹
    expect([...parseDraftRefs(text)].sort()).toEqual(['1203-1350-工作-看片乙-尖啸环-2', '1203-1350-工作-看片乙-碎屑', '1204-1206-工作-边城现状基准', '1205-0100-工作-句末', '1205-0200-工作-逗号', '工作-', '工作-边城-俯视.png'].sort());
  });

  it('预览里各夹（连子夹）的 .md 都读，记到预览/ 下第一层的夹名；别的后缀不读', () => {
    const preview = tempRoot();
    writeAt(preview, '1205-0100-甲/00-说明.md', now);
    fs.writeFileSync(path.join(preview, '1205-0100-甲/00-说明.md'), '![x](/d/run/草稿/1205-0000-工作-一/a.png)');
    writeAt(preview, '1205-0100-甲/1204-0053-工作-挪进来的/00-说明.md', now);
    fs.writeFileSync(path.join(preview, '1205-0100-甲/1204-0053-工作-挪进来的/00-说明.md'), 'run/草稿/1204-0053-工作-二/');
    writeAt(preview, '1205-0200-乙/02-方案.md', now);
    fs.writeFileSync(path.join(preview, '1205-0200-乙/02-方案.md'), 'run/草稿/1205-0000-工作-一/b.png');
    writeAt(preview, '1205-0200-乙/表.tsv', now);
    fs.writeFileSync(path.join(preview, '1205-0200-乙/表.tsv'), 'run/草稿/1205-0000-工作-三/');
    expect(Object.fromEntries(previewDraftRefs(preview))).toEqual({ '1205-0000-工作-一': ['1205-0100-甲', '1205-0200-乙'], '1204-0053-工作-二': ['1205-0100-甲'] });
    expect(previewDraftRefs(path.join(preview, '没有'))).toEqual(new Map());
  });
});

describe('草稿只留 5 小时', () => {
  it('按夹里最新的改动算（连子目录），不只看夹名；被预览引用的不删另列；不按日期起名的不管', () => {
    const root = tempRoot();
    const old = now - 6 * hourMs;
    writeAt(root, '1206-0500-工作-旧/a.png', old, 100);
    writeAt(root, '1206-0500-工作-旧/子/b.png', old, 50);
    writeAt(root, '1206-0400-工作-旧但刚写/a.png', old);
    writeAt(root, '1206-0400-工作-旧但刚写/子/孙/新.png', now - hourMs);
    writeAt(root, '1206-0300-工作-被引用/a.png', old);
    writeAt(root, '1206-1000-工作-新/a.png', old); // 夹名在 5 小时内：不 stat，照留
    writeAt(root, '配音/作品/句/a.wav', now - 30 * 24 * hourMs);
    writeAt(root, '1204-工作-手建的/a.png', old);
    const plan = planDraftSweep({ root, now, keepMs, references: () => new Map([['1206-0300-工作-被引用', ['1206-0900-预览甲']]]) });
    expect(plan.remove.map((d) => [d.name, d.size])).toEqual([['1206-0500-工作-旧', 150]]);
    expect(plan.referenced).toEqual([{ name: '1206-0300-工作-被引用', by: ['1206-0900-预览甲'] }]);
  });

  it('没有过时的夹就不读预览', () => {
    const root = tempRoot();
    writeAt(root, '1206-1000-工作-新/a.png', now);
    let called = 0;
    expect(planDraftSweep({ root, now, keepMs, references: () => (called++, new Map()) })).toEqual({ remove: [], referenced: [] });
    expect(called).toBe(0);
    expect(planDraftSweep({ root: path.join(root, '没有'), now, keepMs, references: () => new Map() })).toEqual({ remove: [], referenced: [] });
  });

  it('删前再看一眼：计划算完又往夹里加了东西就不删', () => {
    const root = tempRoot();
    const t = Date.now();
    const old = t - 6 * hourMs;
    writeAt(root, `${stamp(old)}-工作-甲/a.png`, old, 7);
    writeAt(root, `${stamp(old)}-工作-乙/a.png`, old, 9);
    const plan = planDraftSweep({ root, now: t, keepMs, references: () => new Map() });
    expect(plan.remove).toHaveLength(2);
    fs.writeFileSync(path.join(root, `${stamp(old)}-工作-乙/刚加.png`), 'x');
    expect(executeDraftSweep(plan, t - keepMs)).toEqual({ count: 1, bytes: 7 });
    expect(fs.readdirSync(root)).toEqual([`${stamp(old)}-工作-乙`]);
  });

  it('走树：给了 stopAfter 碰到新的就停；不跟符号链接', () => {
    const root = tempRoot();
    writeAt(root, 'a/b/c.png', now - 10 * hourMs, 30);
    fs.symlinkSync(path.join(root, 'a'), path.join(root, 'a', '链'));
    fs.utimesSync(path.join(root, 'a'), new Date(now - 10 * hourMs), new Date(now - 10 * hourMs));
    const whole = treeStat(path.join(root, 'a'))!;
    expect(whole.size).toBe(30);
    expect(treeStat(path.join(root, 'a'), now - 20 * hourMs)).toBeNull();
    expect(treeStat(path.join(root, '没有'))).toEqual({ size: 0, latest: 0 });
  });

  it('一个进程每个草稿根只清一次，打删了多少和引用提示；出错只报一行', () => {
    const root = tempRoot();
    const preview = tempRoot();
    const old = Date.now() - 6 * hourMs;
    writeAt(root, `${stamp(old)}-工作-旧/a.png`, old);
    writeAt(root, `${stamp(old)}-工作-留/a.png`, old);
    writeAt(preview, '1206-0000-给人看/00-说明.md', old);
    fs.writeFileSync(path.join(preview, '1206-0000-给人看/00-说明.md'), `![](run/草稿/${stamp(old)}-工作-留/a.png)`);
    const lines: string[] = [];
    sweepDraftsOnce(root, { previewRoot: preview, log: (l) => lines.push(l) });
    expect(fs.readdirSync(root)).toEqual([`${stamp(old)}-工作-留`]);
    expect(lines).toEqual([`草稿清理：删了 1 个超过 5 小时没动的草稿夹（0 MB）`, `草稿 ${stamp(old)}-工作-留 被预览夹 1206-0000-给人看 引用，没删：挪进预览夹（同盘 mv 不占空间），链接跟着改`]);
    sweepDraftsOnce(root, { previewRoot: preview, log: (l) => lines.push(l) });
    expect(lines).toHaveLength(2);
    // 草稿根是个文件：读不了目录，只报一行
    sweepDraftsOnce(writeAt(tempRoot(), '是文件', old), { log: (l) => lines.push(l) });
    expect(lines.at(-1)).toMatch(/^!! 草稿清理没做成（照常建夹）：/);
  });
});
