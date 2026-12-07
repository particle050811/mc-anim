import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveVenvBin, resolveVenvRoot, sameUvLock } from './python环境.ts';

const dirs: string[] = [];
const makeTemp = (label: string) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `anim-pyvenv-${label}-`));
  dirs.push(d);
  return d;
};

const writeFile = (filePath: string, content = '') => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
};

afterEach(() => {
  while (dirs.length) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('python环境', () => {
  it('worktree 没建 .venv 且 uv.lock 一致时复用主检出的 .venv', () => {
    const mainDir = makeTemp('main');
    const wtDir = makeTemp('wt');
    writeFile(path.join(mainDir, 'uv.lock'), 'version = 1\nlock = "same"\n');
    writeFile(path.join(wtDir, 'uv.lock'), 'version = 1\nlock = "same"\n');
    writeFile(path.join(mainDir, '.venv', 'bin', 'ruff'), '');
    writeFile(path.join(mainDir, '.venv', 'Scripts', 'pytest.exe'), '');

    expect(sameUvLock(wtDir, mainDir)).toBe(true);
    expect(resolveVenvRoot(wtDir, { mainDir })).toBe(mainDir);
    expect(resolveVenvBin(wtDir, 'ruff', { mainDir, windows: false })).toBe(path.join(mainDir, '.venv', 'bin', 'ruff'));
    expect(resolveVenvBin(wtDir, 'pytest', { mainDir, windows: true })).toBe(path.join(mainDir, '.venv', 'Scripts', 'pytest.exe'));
    expect(resolveVenvBin(wtDir, 'missing', { mainDir, windows: false })).toBeNull();
  });

  it('uv.lock 不同或缺失时不复用主检出 .venv；本检出已有 .venv 时优先用自己的', () => {
    const mainDir = makeTemp('main');
    const wtDir = makeTemp('wt');
    writeFile(path.join(mainDir, 'uv.lock'), 'lock = "v1"\n');
    writeFile(path.join(wtDir, 'uv.lock'), 'lock = "v2"\n');
    writeFile(path.join(mainDir, '.venv', 'bin', 'ruff'), '');

    expect(sameUvLock(wtDir, mainDir)).toBe(false);
    expect(resolveVenvRoot(wtDir, { mainDir })).toBeNull();
    expect(resolveVenvBin(wtDir, 'ruff', { mainDir, windows: false })).toBeNull();

    // 本检出自己建了 .venv 时直接用本检出的，即使 uv.lock 和主检出不同
    writeFile(path.join(wtDir, '.venv', 'bin', 'ruff'), '');
    expect(resolveVenvRoot(wtDir, { mainDir })).toBe(wtDir);
    expect(resolveVenvBin(wtDir, 'ruff', { mainDir, windows: false })).toBe(path.join(wtDir, '.venv', 'bin', 'ruff'));
  });
});
