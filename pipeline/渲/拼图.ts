// 拼图：任意几张图按行列拼一张 PNG（out 是 .jpg/.jpeg 就出 JPEG，Agent 自己看的接触表用），每格上方标名字（可再带一行说明），整张可加标题。anim preview grid 和 frames、still 的 --contact 都用它。
// 用户 11-24 定渲染和拼图分开：接触表只标组号和短名看不懂，要能自己写标签另拼。
// 中文要字体（ffmpeg 没带 drawtext），所以拿渲染用的浏览器截一张本地 HTML（经渲染后端的 launchBrowser，不打包）、CDP 截图；
// 字体只写字体族名，Mac、Windows、Linux 各取各的。chrome-headless-shell 自己的 --screenshot 在这台 Mac 上不退出或不出文件（11-17 试过）。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'smol-toml';
import { realBackend, type RenderBackend } from './后端.ts';
import { agentJpegQuality } from './设置.ts';

/** 一格一张图；strip 是几张等宽横排当一格（连拍条） */
export type GridTile = { name: string; note?: string } & ({ file: string } | { strip: readonly string[] });
/** cols 不给排成近似方阵（2 张并排、4 张 2×2、5～9 张每行 3 格）；tileWidth 不给取第一张的宽、最多 1920（4K 原图缩一半） */
export type GridSpec = { tiles: GridTile[]; title?: string; cols?: number; tileWidth?: number; /** 标签用小字，格子矮的连拍条用 */ smallLabels?: boolean };
const tileFiles = (t: GridTile) => ('strip' in t ? t.strip : [t.file]);

export const maxDefaultTileWidth = 1920;
const gap = 6;

export const gridCols = (spec: GridSpec) => spec.cols ?? Math.ceil(Math.sqrt(spec.tiles.length));

/** 标签文字：命令行里写的字面 \n 也当换行（shell 单引号里打不出真换行）；第一行是名字，其余是说明 */
export const splitLabel = (label: string): { name: string; note?: string } => {
  const [name, ...rest] = label.replaceAll('\\n', '\n').split('\n');
  const note = rest.join('\n').trim();
  return note ? { name: name!.trim(), note } : { name: name!.trim() };
};

const htmlEscape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const lines = (s: string) => s.split('\n').map(htmlEscape).join('<br>');

/** 拼图页：每行一个 grid，标签占第 1 行、图占第 2 行，同一行的标签一样高、图顶对齐；格子之间露出灰底当分隔。格宽是 CSS 变量 --w，截图前在页面里按图的原宽定 */
export const gridHtml = (spec: GridSpec): string => {
  const cols = gridCols(spec);
  const rows: string[] = [];
  for (let r = 0; r * cols < spec.tiles.length; r++) {
    const row = spec.tiles.slice(r * cols, (r + 1) * cols);
    const labels = row.map((t, i) => `<div class="l" style="grid-column:${i + 1}"><div class="n">${lines(t.name)}</div>${t.note ? `<div class="d">${lines(t.note)}</div>` : ''}</div>`);
    const img = (file: string, style = '') => `<img${style} src="${pathToFileURL(file).href}">`;
    const images = row.map((t, i) => ('strip' in t ? `<div class="s" style="grid-column:${i + 1}">${t.strip.map((f) => img(f)).join('')}</div>` : img(t.file, ` style="grid-column:${i + 1}"`)));
    rows.push(`<div class="r">${labels.join('')}${images.join('')}</div>`);
  }
  const title = spec.title ? `<div class="t">${lines(spec.title)}</div>` : '';
  return `<!doctype html><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}html,body{background:#444}body{width:calc(${cols} * var(--w) + ${(cols - 1) * gap}px);display:flex;flex-direction:column;gap:${gap}px;font-family:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC",sans-serif}
.t{background:#111;padding:18px 20px 12px;color:#ffe678;font-weight:600;font-size:52px;line-height:1.25}
.r{display:grid;grid-template-columns:repeat(${cols},var(--w));column-gap:${gap}px}
.l{grid-row:1;background:#141414;padding:10px 16px;color:#fff;overflow-wrap:anywhere}.n{font-weight:600;font-size:34px;line-height:44px}.d{font-size:28px;line-height:38px;color:#c8c8c8}
img{grid-row:2;display:block;width:var(--w);height:auto}.s{grid-row:2;display:flex;gap:2px}.s img{flex:1 1 0;min-width:0;width:0}${spec.smallLabels ? '.l{padding:3px 10px}.n{font-size:22px;line-height:30px}.t{font-size:26px;padding:8px 10px}' : ''}</style>${title}${rows.join('')}`;
};

/** 命令行成对给的「图 标签」→ 格子；图按 cwd 解析 */
export const gridTilesFromPairs = (pairs: readonly string[], cwd = process.cwd()): GridTile[] => {
  if (!pairs.length || pairs.length % 2) throw new Error(`图和标签要成对给（现在 ${pairs.length} 个）：<图> <标签> [<图> <标签>…]，标签里 \\n 分两行`);
  const tiles: GridTile[] = [];
  for (let i = 0; i < pairs.length; i += 2) tiles.push({ file: path.resolve(cwd, pairs[i]!), ...splitLabel(pairs[i + 1]!) });
  return tiles;
};

/**
 * 清单文件（toml）：title、cols、width（每格宽）可省；[[tile]] 每格 image（相对清单所在目录）、name，可加 note（第二行说明）。
 * out 可省，默认清单旁边同名 .png
 */
export const readGridManifest = (file: string): GridSpec & { out: string } => {
  const dir = path.dirname(path.resolve(file));
  let doc: Record<string, unknown>;
  try {
    doc = parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`拼图清单 ${file} 读不了：${(e as Error).message}`);
  }
  const known = new Set(['title', 'cols', 'width', 'out', 'tile']);
  const unknown = Object.keys(doc).filter((k) => !known.has(k));
  if (unknown.length) throw new Error(`拼图清单 ${file} 里不认识 ${unknown.join('、')}：认的是 title、cols、width、out、[[tile]]`);
  const raw = doc['tile'];
  if (!Array.isArray(raw) || !raw.length) throw new Error(`拼图清单 ${file} 要有 [[tile]]（每格 image、name，可加 note）`);
  const tiles = raw.map((t: Record<string, unknown>, i): GridTile => {
    const bad = Object.keys(t).filter((k) => !['image', 'name', 'note'].includes(k));
    if (bad.length) throw new Error(`拼图清单 ${file} 第 ${i + 1} 格不认识 ${bad.join('、')}：认的是 image、name、note`);
    if (typeof t['image'] !== 'string' || typeof t['name'] !== 'string') throw new Error(`拼图清单 ${file} 第 ${i + 1} 格要有 image 和 name（字符串）`);
    if (t['note'] !== undefined && typeof t['note'] !== 'string') throw new Error(`拼图清单 ${file} 第 ${i + 1} 格的 note 要是字符串`);
    return { file: path.resolve(dir, t['image']), name: t['name'], ...(t['note'] ? { note: t['note'] as string } : {}) };
  });
  const num = (k: string) => {
    const v = doc[k];
    if (v === undefined) return undefined;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new Error(`拼图清单 ${file} 的 ${k} 要是正整数`);
    return v;
  };
  if (doc['title'] !== undefined && typeof doc['title'] !== 'string') throw new Error(`拼图清单 ${file} 的 title 要是字符串`);
  if (doc['out'] !== undefined && typeof doc['out'] !== 'string') throw new Error(`拼图清单 ${file} 的 out 要是字符串`);
  const out = doc['out'] ? path.resolve(dir, doc['out'] as string) : path.join(dir, `${path.basename(file, path.extname(file))}.png`);
  return { tiles, title: doc['title'] as string | undefined, cols: num('cols'), tileWidth: num('width'), out };
};

type ShotPage = {
  setViewport: (v: { width: number; height: number; deviceScaleFactor: number }) => Promise<void>;
  goto: (o: { url: string; timeout: number }) => Promise<unknown>;
  _client: () => { send: (method: string, params: object) => Promise<unknown> };
};

/** Remotion 的 CDPSession.send 把结果包在 value 里（求解缓存收集.ts 同样这么取） */
const unwrap = <T>(r: unknown): T => ((r as { value?: T }).value ?? r) as T;

export const isJpegFile = (file: string) => /\.jpe?g$/i.test(file);

const checkGrid = (spec: GridSpec) => {
  if (!spec.tiles.length) throw new Error('拼图至少要一张图');
  const missing = spec.tiles.flatMap(tileFiles).filter((f) => !fs.existsSync(f));
  if (missing.length) throw new Error(`这些图不在：${missing.join('、')}`);
  if (spec.cols !== undefined && (!Number.isInteger(spec.cols) || spec.cols < 1)) throw new Error('每行几张要是正整数');
};

/** 一次拼几张，共用一个浏览器；按 out 的扩展名出 PNG 或 JPEG，返回各张的宽高 */
export const writeGrids = async (sheets: readonly { spec: GridSpec; out: string }[], backend: RenderBackend = realBackend): Promise<[number, number][]> => {
  for (const { spec } of sheets) checkGrid(spec);
  const browser = await backend.launchBrowser({ logLevel: 'error' });
  try {
    const page = (await browser.newPage({ context: () => null, logLevel: 'error', indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {} })) as unknown as ShotPage;
    const sizes: [number, number][] = [];
    for (const { spec, out } of sheets) sizes.push(await shootGrid(page, spec, out));
    return sizes;
  } finally {
    await browser.close({ silent: true });
  }
};

const shootGrid = async (page: ShotPage, spec: GridSpec, out: string): Promise<[number, number]> => {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const htmlFile = path.join(path.dirname(out), `.拼图-${process.pid}.html`);
  fs.writeFileSync(htmlFile, gridHtml(spec));
  try {
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    await page.goto({ url: pathToFileURL(htmlFile).href, timeout: 60_000 });
    const cdp = page._client();
    // 等图解码完，按第一张的原宽定格宽（不读文件头，PNG、JPEG、WebP 都认），量出整张多大
    const expression = `(async () => {
      const imgs = [...document.images];
      await Promise.all(imgs.map((i) => i.decode()));
      document.documentElement.style.setProperty('--w', ${spec.tileWidth ?? `Math.min(${maxDefaultTileWidth}, imgs[0].naturalWidth)`} + 'px');
      const r = document.body.getBoundingClientRect();
      return [Math.ceil(r.width), Math.ceil(r.height)];
    })()`;
    const measured = unwrap<{ result: { value?: [number, number] }; exceptionDetails?: { exception?: { description?: string } } }>(await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }));
    if (measured.exceptionDetails || !measured.result.value) throw new Error(`拼图页没排出来（多半有图解不了码）：${measured.exceptionDetails?.exception?.description ?? '没量到尺寸'}`);
    const [width, height] = measured.result.value;
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    const format = isJpegFile(out) ? { format: 'jpeg', quality: agentJpegQuality } : { format: 'png' };
    const shot = unwrap<{ data: string }>(await cdp.send('Page.captureScreenshot', { ...format, clip: { x: 0, y: 0, width, height, scale: 1 }, captureBeyondViewport: true }));
    fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
    return [width, height];
  } finally {
    fs.rmSync(htmlFile, { force: true });
  }
};

/** 接触表一页大约多宽、最多多高：Claude 看图长边超过约 1568 会先缩小，页再大格子就看不清了 */
const sheetWidth = 1920, sheetHeight = 1600;
/** 小字标签一行连边距 */
const sheetLabelHeight = 36;

export type SheetLayout = { cols?: number; tileWidth?: number };
/** 接触表怎么排：张数少就排大一点（4 张 2×2、9 张每行 3 格、再多每行 4 格一页 20 格）；只给每行几格或每格宽，另一个照页宽算。aspect 是图的高比宽 */
export const sheetLayout = (count: number, { cols, tileWidth }: SheetLayout = {}, aspect = 9 / 16) => {
  const perRow = cols ?? (tileWidth ? Math.max(1, Math.floor(sheetWidth / tileWidth)) : count <= 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4);
  const width = tileWidth ?? Math.round(sheetWidth / perRow);
  return { cols: perRow, tileWidth: width, perPage: perRow * Math.max(1, Math.floor(sheetHeight / (width * aspect + sheetLabelHeight))) };
};

/** 一批图按顺序拼成几页接触表，放在 dir 里、文件名排最前；返回各页文件 */
export const writeContactSheets = async (tiles: readonly GridTile[], o: { dir: string; ext: 'png' | 'jpg'; title?: string; aspect?: number } & SheetLayout, backend: RenderBackend = realBackend): Promise<string[]> => {
  const { cols, tileWidth, perPage } = sheetLayout(tiles.length, o, o.aspect);
  const count = Math.ceil(tiles.length / perPage);
  const sheets = Array.from({ length: count }, (_, i) => ({
    spec: { tiles: tiles.slice(i * perPage, (i + 1) * perPage), cols, tileWidth, smallLabels: true, ...(o.title ? { title: count > 1 ? `${o.title}　${i + 1}/${count}` : o.title } : {}) },
    out: path.join(o.dir, `00-接触表${count > 1 ? `-${i + 1}` : ''}.${o.ext}`),
  }));
  await writeGrids(sheets, backend);
  return sheets.map((s) => s.out);
};

/** 拼图写到 out（按扩展名出 PNG 或 JPEG）；返回整张的宽高 */
export const writeGrid = async (spec: GridSpec, out: string, backend: RenderBackend = realBackend): Promise<[number, number]> => (await writeGrids([{ spec, out }], backend))[0]!;
