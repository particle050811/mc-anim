// Remotion 4.0.537 的 bundle() 会在产物 index.html 里硬编码 `window.remotion_audioEnabled = true;`、
// `window.remotion_videoEnabled = true;`，页面解析 HTML 时把 Puppeteer 经 evaluateOnNewDocument 注入的
// `false`（renderStill、renderFrames({ muted: true })、renderMedia({ muted: true })、getCompositions）覆盖回 true，
// 导致静帧与静音渲染照样触发 @remotion/media 的逐帧 Extracting audio。
// 打包后原地改成仅在未定义时赋默认值；不碰打包规则，不影响任何段的指纹。
import fs from 'node:fs';
import path from 'node:path';

const patches: readonly [string, string][] = [
  [
    '<script>window.remotion_audioEnabled = true;</script>',
    '<script>if (window.remotion_audioEnabled === undefined) window.remotion_audioEnabled = true;</script>',
  ],
  [
    '<script>window.remotion_videoEnabled = true;</script>',
    '<script>if (window.remotion_videoEnabled === undefined) window.remotion_videoEnabled = true;</script>',
  ],
];

export const patchBundledHtmlMediaFlags = (html: string): string => {
  let out = html;
  for (const [target, replacement] of patches) {
    const parts = out.split(target);
    if (parts.length !== 2) throw new Error(`打包产物 index.html 应恰好命中一次「${target}」（实际 ${parts.length - 1} 次）；请核对锁定的 Remotion 版本`);
    out = parts.join(replacement);
  }
  return out;
};

export const patchBundleMediaFlags = (bundleDir: string): void => {
  const indexPath = path.join(bundleDir, 'index.html');
  const html = fs.readFileSync(indexPath, 'utf8');
  fs.writeFileSync(indexPath, patchBundledHtmlMediaFlags(html), 'utf8');
};
