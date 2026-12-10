import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { patchBundledHtmlMediaFlags, patchBundleMediaFlags } from './静音页修补.ts';

describe('patchBundledHtmlMediaFlags', () => {
  it('把硬编码的 audioEnabled/videoEnabled 改为仅未定义时赋默认值', () => {
    const html = [
      '<html><body>',
      '<script>window.remotion_audioEnabled = true;</script>',
      '<script>window.remotion_videoEnabled = true;</script>',
      '</body></html>',
    ].join('\n');
    const patched = patchBundledHtmlMediaFlags(html);
    expect(patched).toContain('if (window.remotion_audioEnabled === undefined) window.remotion_audioEnabled = true;');
    expect(patched).toContain('if (window.remotion_videoEnabled === undefined) window.remotion_videoEnabled = true;');
    expect(patched).not.toContain('<script>window.remotion_audioEnabled = true;</script>');
  });

  it('片段缺失或重复时报错，防止升级版本静默失效', () => {
    expect(() => patchBundledHtmlMediaFlags('<html></html>')).toThrow(/恰好命中一次/);
    const dup = '<script>window.remotion_audioEnabled = true;</script>'.repeat(2) + '<script>window.remotion_videoEnabled = true;</script>';
    expect(() => patchBundledHtmlMediaFlags(dup)).toThrow(/恰好命中一次/);
  });

  it('支持直接原地修补打包目录的 index.html', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-html-patch-'));
    try {
      const f = path.join(dir, 'index.html');
      fs.writeFileSync(f, '<script>window.remotion_audioEnabled = true;</script><script>window.remotion_videoEnabled = true;</script>');
      patchBundleMediaFlags(dir);
      const result = fs.readFileSync(f, 'utf8');
      expect(result).toContain('if (window.remotion_audioEnabled === undefined)');
      expect(result).toContain('if (window.remotion_videoEnabled === undefined)');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
