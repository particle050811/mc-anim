import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { timingEstimator } from './记录.ts';

it('一批估时沿用同一份记录，最近五次成功按标签隔离，下一批可见追加', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-估时-'));
  try {
    const file = path.join(dir, '耗时.tsv');
    expect(timingEstimator(file)('甲')).toBeNull();
    const row = (name: string, sec: number, code = 0) => `时间\t${name}\t${sec}\t${code}\t主机\t命令\n`;
    fs.writeFileSync(file, '表头\n' + [88, 1, 7, 3, 5, 2].map((n) => row('甲', n)).join('') + row('乙', 8) + row('甲', 99, 1) + row('乙', 2));
    const estimate = timingEstimator(file);
    expect(estimate('甲')).toBe(3);
    fs.appendFileSync(file, row('乙', 4));
    expect(estimate('乙')).toBe(8);
    expect(estimate('丙')).toBeNull();
    expect(timingEstimator(file)('乙')).toBe(4);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
