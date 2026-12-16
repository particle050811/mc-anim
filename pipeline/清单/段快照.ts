// 仅给静帧复用已校验的段定义。清单和选择器照常读，画面、地形计划、试参仍按本次输入处理。
// 普通命令不进这个作用域。缓存只放原生 Node 实际读过、能无损往返 JSON 的段数据。
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import type { SegmentDef } from '../../engine/段/段定义.ts';

export type SegmentSnapshot = { file: string; key: string };
const active = new AsyncLocalStorage<Map<string, SegmentDef>>();
const checksum = (key: string, text: string) => createHash('sha256').update(key).update(text).digest('hex');

export const readSegFile = async (file: string): Promise<SegmentDef> => {
  const snapshot = active.getStore();
  const found = snapshot?.get(file);
  if (found) return found;
  const m = (await import(pathToFileURL(file).href)) as { default?: SegmentDef };
  if (!m.default) throw new Error(`${file} 没有 export default defineSeg(...)`);
  snapshot?.set(file, m.default);
  return m.default;
};

const readSnapshot = ({ file, key }: SegmentSnapshot) => {
  try {
    const { hash, entries } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (hash === checksum(key, JSON.stringify(entries))) return new Map<string, SegmentDef>(entries);
  } catch {
    // 初次使用或缓存不完整时，照常读源码。
  }
  return undefined;
};

export const withStillSnapshot = async <T>(source: SegmentSnapshot | undefined, fn: () => Promise<T>): Promise<T> => {
  if (!source) return fn();
  const stored = readSnapshot(source);
  const entries = stored ?? new Map<string, SegmentDef>();
  const result = await active.run(entries, fn);
  if (!stored && entries.size) {
    const tmp = `${source.file}.${process.pid}.tmp`;
    try {
      const items = [...entries];
      const text = JSON.stringify(items);
      if (isDeepStrictEqual(items, JSON.parse(text))) {
        fs.writeFileSync(tmp, JSON.stringify({ hash: checksum(source.key, text), entries: items }));
        fs.renameSync(tmp, source.file);
      }
    } catch {
      // 缓存目录不可写或段数据不能序列化，不影响已经完成的出图。
      try { fs.rmSync(tmp, { force: true }); } catch { /* 只读检出 */ }
    }
  }
  return result;
};
