// 顺手回收（顺手.ts）：一天一次、记一行、只删到点的。数据根指到临时目录，只放运行记录一类（webpack 一类会扫本机的检出）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-顺手回收-'));
process.env.ANIM_DATA = dataRoot;
const { casualReclaim, casualLogFile } = await import('./顺手.ts');
afterAll(() => fs.rmSync(dataRoot, { recursive: true, force: true }));

const dayMs = 24 * 3600 * 1000;
/** 写一份运行记录，改动时间照名字里的时间（命令结束时写的） */
const record = (name: string) => {
  const f = path.join(dataRoot, 'run', '运行记录', name);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, '{}');
  const [, y, mo, d, h, mi, se] = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(name)!.map(Number) as number[];
  const t = new Date(Date.UTC(y!, mo! - 1, d!, h!, mi!, se!));
  fs.utimesSync(f, t, t);
  return f;
};

describe('顺手回收', () => {
  it('到点才做：删到点的、记一行；一天之内再调只看一眼记录的时间', async () => {
    const now = Date.UTC(2026, 11, 6, 12, 0);
    const old = record('20261101-000000-still-1.json');
    const film = record('20261101-000000-film-2.json');
    const fresh = record('20261205-000000-still-3.json');
    const lines: string[] = [];
    await casualReclaim({ now, kinds: ['运行记录'], log: (l) => lines.push(l) });
    expect([fs.existsSync(old), fs.existsSync(film), fs.existsSync(fresh)]).toEqual([false, true, true]);
    expect(lines).toEqual(['顺手回收：删了 1 项 2 B（运行记录 1；每天一次，全量用 anim cache gc）']);
    const log = fs.readFileSync(casualLogFile(), 'utf8').trim().split('\n');
    expect(log).toEqual(['时间（UTC）\t删了几项\t大小\t各类', '2026-12-06T12:00:00Z\t1\t2\t运行记录 1']);
    const again = record('20261001-000000-check-4.json');
    await casualReclaim({ now: now + dayMs - 1, kinds: ['运行记录'], log: (l) => lines.push(l) });
    expect(fs.existsSync(again)).toBe(true);
    await casualReclaim({ now: now + dayMs, kinds: ['运行记录'], log: (l) => lines.push(l) });
    expect(fs.existsSync(again)).toBe(false);
    expect(fs.readFileSync(casualLogFile(), 'utf8').trim().split('\n')).toHaveLength(3);
  });
});
