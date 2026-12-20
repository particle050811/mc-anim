// 真 webpack 连用同一份持久缓存，换选段、换锁后都得拿到正确内容；模块未取值时不请求大图。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { expect, it, vi } from 'vitest';
import webpack from 'webpack';
import { lazyPng, selectPictures, solverUsage } from './按需打包.ts';

it('共用缓存来回换段和大贴图，保留段定义，未选段误用时报错', async () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'anim-选段-')));
  const root = path.join(dir, '段');
  const bytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
  const nativeBytes = Uint8Array;
  const read = vi.fn();
  class Request {
    open(_method: string, file: string) { read(file); }
    overrideMimeType() {}
    send() {}
    status = 200;
    responseText = Array.from(bytes, (b) => String.fromCharCode(b < 128 ? b : b + 0xf700)).join('');
  }
  const build = async (pick: string, hash: string, index: number) => {
    const resource = path.join(dir, 'store', hash.slice(0, 2), hash);
    fs.mkdirSync(path.dirname(resource), { recursive: true });
    fs.writeFileSync(resource, Buffer.alloc(1024 * 1024));
    const output = path.join(dir, String(index));
    const files = new Map<string, string>();
    const solver = solverUsage([path.join(dir, '航线.js')]);
    const compiler = webpack({
      mode: 'development', target: 'node', devtool: false, context: dir, entry: './入口.js',
      cache: { type: 'filesystem', cacheDirectory: path.join(dir, '缓存'), name: '同一份' },
      output: { path: output, publicPath: './', filename: 'main.cjs', library: { type: 'commonjs2' } },
      plugins: [
        solver.plugin,
        new webpack.NormalModuleReplacementPlugin(/^asset:图$/, resource + '?anim资产=.png'),
        selectPictures(['甲', '乙'].map((name) => ({ dir: path.join(root, name), selected: name === pick, segment: {
          width: 1280, height: 720, sec: index + 1, scene: '湖边?#', sceneWindow: { startSec: 0, endSec: index + 1 },
        } }))),
        lazyPng(files, { 图: { lib: 'store', sha256: hash, size: 1024 * 1024, suffix: '.png' } }, dir),
      ],
    });
    const stats = await new Promise<webpack.Stats>((ok, reject) => compiler.run((e, s) => e ? reject(e) : ok(s!)));
    await new Promise<void>((ok, reject) => compiler.close((e) => e ? reject(e) : ok()));
    if (stats.hasErrors()) throw new Error(stats.toString('errors-only'));
    expect(solver.needed()).toBe(pick === '甲');
    expect(files.get(hash)).toBe(resource);
    return createRequire(import.meta.url)(path.join(output, 'main.cjs'));
  };
  try {
    vi.stubGlobal('XMLHttpRequest', Request);
    fs.writeFileSync(path.join(dir, '航线.js'), 'export const length = 123;');
    fs.writeFileSync(path.join(dir, '入口.js'), `
      export const defs = import.meta.webpackContext('./段', {regExp: /段\\.ts$/});
      export const pictures = import.meta.webpackContext('./段', {regExp: /画面\\.tsx$/, mode: 'lazy'});
    `);
    for (const name of ['甲', '乙']) {
      fs.mkdirSync(path.join(root, name), { recursive: true });
      fs.writeFileSync(path.join(root, name, '段.ts'), `export default "${name}"`);
      const route = name === '甲' ? "export { length } from '../../航线.js';" : '';
      fs.writeFileSync(path.join(root, name, '画面.tsx'), `${route} import png from 'asset:图'; export {default as name} from './段.ts'; export const load = () => png; export {default as other} from '../${name === '甲' ? '乙' : '甲'}/段.ts';`);
    }
    for (const [i, pick] of ['甲', '乙', '甲'].entries()) {
      read.mockClear();
      const hash = String(i + 1).repeat(64);
      const { defs, pictures } = await build(pick, hash, i);
      expect(defs.keys()).toHaveLength(2);
      expect(pictures.keys()).toHaveLength(2);
      const picture = await pictures('./' + pick + '/画面.tsx');
      expect(picture.name).toBe(pick);
      const other = pick === '甲' ? '乙' : '甲';
      for (const name of [pick, other]) expect(defs('./' + name + '/段.ts').default).toEqual({
        width: 1280, height: 720, sec: i + 1, scene: '湖边?#', sceneWindow: { startSec: 0, endSec: i + 1 },
      });
      expect(picture.other).toBe(other);
      expect(read).not.toHaveBeenCalled();
      // 锁定的 Chrome 带 toBase64，跑单测的 Node 24 没有。只在这个导出求值时模拟浏览器。
      if (i !== 1) vi.stubGlobal('Uint8Array', class extends Uint8Array {
        toBase64() { return Buffer.from(this).toString('base64'); }
      });
      for (let readIndex = 0; readIndex < 2; readIndex++) expect(picture.load()).toBe('data:image/png;base64,' + bytes.toString('base64'));
      vi.stubGlobal('Uint8Array', nativeBytes);
      expect(read).toHaveBeenCalledExactlyOnceWith('./' + hash + '.png');
      await expect(pictures(pick === '甲' ? './乙/画面.tsx' : './甲/画面.tsx')).rejects.toThrow('未选择该段');
    }
  } finally {
    vi.unstubAllGlobals();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
