// 连续重构时，同一原渲提交、同一批帧可能反复校验。只在旧检出重新算出的完整指纹相同时复用旧源 PNG 的摘要。
// 不缓存新代码的结论。新帧仍每次实渲，有差别就用原渲提交重出整批无损图，继续按原门槛比较。
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { config, isWindows } from '../环境/配置.ts';
import { runCapture } from '../环境/子进程.ts';
import { expectedVersion } from '../渲/浏览器.ts';
import { stableJson } from '../指纹/指纹.ts';
import type { RenderSource } from './旧代码出帧.ts';
import type { SourceProof } from './段签.ts';

const hashOf = (value: unknown) => createHash('sha256').update(stableJson(value)).digest('hex');

export const sourceProof = (work: string, segment: string, source: RenderSource, frames: readonly number[], hashes: string[]): SourceProof => ({
  key: hashOf({
    work, segment, commit: source.commit, fingerprint: source.fingerprint, frames, hashes,
    host: os.hostname(), system: os.version(), platform: process.platform, arch: process.arch,
    browser: expectedVersion(), gl: config('gl'), node: process.version,
  }),
  hashes,
});

export const matchingProof = (proof: SourceProof | undefined, work: string, segment: string, source: RenderSource, frames: readonly number[]) => {
  if (!proof || !Array.isArray(proof.hashes) || proof.hashes.length !== frames.length || !proof.hashes.every((s) => /^[a-f0-9]{64}$/.test(s))) return;
  if (sourceProof(work, segment, source, frames, proof.hashes).key === proof.key) return proof;
};

// 旧提交没有机器接口。只读紧挨状态行的缩进 JSON，校验行上短指纹和整份项的哈希；旧格式认不出就实渲。
export const parseSourceFingerprints = (text: string) => {
  const actual = new Map<string, string>();
  for (const m of text.replaceAll('\r\n', '\n').matchAll(/^[✓◐✗]\s+(?:\d+-\d+\s+)?(\S+)\s+([a-f0-9]{16})[^\n]*\n    (\{\n[\s\S]*?\n    \})$/gm)) {
    const fingerprint = hashOf(JSON.parse(m[3]!));
    if (fingerprint.startsWith(m[2]!)) actual.set(m[1]!, fingerprint);
  }
  return actual;
};

export const readSourceFingerprints = (dir: string, work: string, segments: string[]) => {
  try {
    const anim = path.join(dir, isWindows ? 'anim.cmd' : 'anim');
    return parseSourceFingerprints(runCapture([anim, '--work', work, 'stale', ...segments, '--verbose'], { cwd: dir }));
  } catch {
    console.warn('旧检出无法预核指纹，重新出旧源帧');
    return new Map<string, string>();
  }
};
