// 拼图（拼图.ts）：标签拆行、成对参数、清单文件、页面排法；截图要真浏览器，这里只核对交给浏览器的 HTML 和截出来的写到哪
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fakeBackend } from './假后端.ts';
import { gridCols, gridHtml, gridTilesFromPairs, readGridManifest, sheetLayout, splitLabel, writeContactSheets, writeGrid } from './拼图.ts';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'anim-拼图-'));

describe('拼图', () => {
  it('标签：字面 \\n 和真换行都分行，第一行是名字、其余是说明', () => {
    expect(splitLabel('旧浪（main 现在）\\n谱=旧')).toEqual({ name: '旧浪（main 现在）', note: '谱=旧' });
    expect(splitLabel('甲\n一\n二')).toEqual({ name: '甲', note: '一\n二' });
    expect(splitLabel('只有名字')).toEqual({ name: '只有名字' });
  });

  it('成对参数按 cwd 解析图；不成对报错', () => {
    expect(gridTilesFromPairs(['a.png', '甲\\n说明', '/x/b.png', '乙'], '/根')).toEqual([
      { file: path.resolve('/根', 'a.png'), name: '甲', note: '说明' },
      { file: '/x/b.png', name: '乙' },
    ]);
    expect(() => gridTilesFromPairs(['a.png'])).toThrow(/成对/);
    expect(() => gridTilesFromPairs([])).toThrow(/成对/);
  });

  it('默认排成近似方阵；页面里标签转义、按格子放、末行不满也不错位', () => {
    const tiles = (n: number) => Array.from({ length: n }, (_, i) => ({ file: `/图/${i}.png`, name: `格${i}` }));
    expect([1, 2, 4, 5, 9, 10].map((n) => gridCols({ tiles: tiles(n) }))).toEqual([1, 2, 2, 3, 3, 4]);
    expect(gridCols({ tiles: tiles(5), cols: 2 })).toBe(2);
    const html = gridHtml({ tiles: [...tiles(2), { file: '/图/c d.png', name: '<旧>&', note: '风速 8\n谱=旧' }], cols: 2, title: '海面\n第 200 帧' });
    expect(html).toContain('&lt;旧&gt;&amp;');
    expect(html).toContain('风速 8<br>谱=旧');
    expect(html).toContain('<div class="t">海面<br>第 200 帧</div>');
    expect(html.match(/<div class="r">/g)).toHaveLength(2);
    // 第二行只有一格：标签和图都在第 1 列
    const lastRow = html.slice(html.lastIndexOf('<div class="r">'));
    expect(lastRow.match(/grid-column:1/g)).toHaveLength(2);
    expect(lastRow).not.toContain('grid-column:2');
    expect(lastRow).toContain(`src="${pathToFileURL('/图/c d.png').href}"`);
    expect(gridHtml({ tiles: tiles(1) })).not.toContain('class="t"');
    // 连拍条：几张等宽横排当一格，标签还是一个
    const strip = gridHtml({ tiles: [{ strip: ['/图/1.jpg', '/图/2.jpg', '/图/3.jpg'], name: '第 1 镜' }], cols: 1, smallLabels: true });
    expect(strip.match(/<div class="s"[^>]*>(<img[^>]*>){3}<\/div>/g)).toHaveLength(1);
    expect(strip.match(/class="l"/g)).toHaveLength(1);
  });

  it('清单：图相对清单目录，out 默认清单旁边同名 png；不认识的键、缺字段报错', () => {
    const dir = tmp();
    const f = path.join(dir, '海面.toml');
    fs.writeFileSync(f, 'title = "标题"\ncols = 2\nwidth = 800\n[[tile]]\nimage = "a.png"\nname = "旧浪"\nnote = "谱=旧"\n[[tile]]\nimage = "../b.png"\nname = "新浪"\n');
    expect(readGridManifest(f)).toEqual({
      title: '标题', cols: 2, tileWidth: 800, out: path.join(dir, '海面.png'),
      tiles: [{ file: path.join(dir, 'a.png'), name: '旧浪', note: '谱=旧' }, { file: path.resolve(dir, '../b.png'), name: '新浪' }],
    });
    fs.writeFileSync(f, 'out = "出/拼.png"\n[[tile]]\nimage = "a.png"\nname = "甲"\n');
    expect(readGridManifest(f).out).toBe(path.join(dir, '出', '拼.png'));
    fs.writeFileSync(f, 'titel = "x"\n[[tile]]\nimage = "a.png"\nname = "甲"\n');
    expect(() => readGridManifest(f)).toThrow(/不认识 titel/);
    fs.writeFileSync(f, '[[tile]]\nimage = "a.png"\n');
    expect(() => readGridManifest(f)).toThrow(/要有 image 和 name/);
    fs.writeFileSync(f, 'cols = 0\n[[tile]]\nimage = "a.png"\nname = "甲"\n');
    expect(() => readGridManifest(f)).toThrow(/cols 要是正整数/);
    fs.writeFileSync(f, 'title = "x"\n');
    expect(() => readGridManifest(f)).toThrow(/\[\[tile\]\]/);
    fs.rmSync(dir, { recursive: true });
  });

  it('接触表：张数少排大一点，多了每行 4 格一页 20 格；给了每行几格或每格宽就照给的', () => {
    expect([1, 2, 4, 5, 9, 10, 200].map((n) => sheetLayout(n))).toEqual([
      { cols: 1, tileWidth: 1920, perPage: 1 },
      { cols: 2, tileWidth: 960, perPage: 4 },
      { cols: 2, tileWidth: 960, perPage: 4 },
      { cols: 3, tileWidth: 640, perPage: 12 },
      { cols: 3, tileWidth: 640, perPage: 12 },
      { cols: 4, tileWidth: 480, perPage: 20 },
      { cols: 4, tileWidth: 480, perPage: 20 },
    ]);
    expect(sheetLayout(30, { cols: 6 })).toEqual({ cols: 6, tileWidth: 320, perPage: 42 });
    expect(sheetLayout(30, { tileWidth: 600 })).toEqual({ cols: 3, tileWidth: 600, perPage: 12 });
    // 竖片一格很高：至少放一行
    expect(sheetLayout(4, {}, 16 / 9).perPage).toBe(2);
  });

  it('截图：量出的尺寸当视口和截图框，写到 out、删掉临时页；图不在先报错', async () => {
    const dir = tmp();
    const img = path.join(dir, 'a.png');
    fs.writeFileSync(img, 'png');
    const calls: { method: string; params: Record<string, unknown> }[] = [];
    const viewports: unknown[] = [];
    let closed = false;
    const page = {
      setViewport: async (v: unknown) => void viewports.push(v),
      goto: async ({ url }: { url: string }) => expect(fs.readFileSync(new URL(url), 'utf8')).toContain('a.png'),
      _client: () => ({
        send: async (method: string, params: Record<string, unknown>) => {
          calls.push({ method, params });
          return method === 'Runtime.evaluate' ? { value: { result: { value: [806, 500] } } } : { value: { data: Buffer.from('拼好的').toString('base64') } };
        },
      }),
    };
    const { backend } = fakeBackend({ launchBrowser: (async () => ({ newPage: async () => page, close: async () => void (closed = true) })) as never });
    const out = path.join(dir, '出', '拼.png');
    expect(await writeGrid({ tiles: [{ file: img, name: '甲' }], tileWidth: 800 }, out, backend)).toEqual([806, 500]);
    expect(fs.readFileSync(out, 'utf8')).toBe('拼好的');
    expect(String(calls[0]!.params['expression'])).toContain("800 + 'px'");
    expect(calls[1]!.params['clip']).toEqual({ x: 0, y: 0, width: 806, height: 500, scale: 1 });
    expect(viewports.at(-1)).toEqual({ width: 806, height: 500, deviceScaleFactor: 1 });
    expect(closed).toBe(true);
    expect(calls[1]!.params['format']).toBe('png');
    // .jpg 出 JPEG（Agent 自己看的接触表）
    await writeGrid({ tiles: [{ file: img, name: '甲' }] }, path.join(dir, '拼.jpg'), backend);
    expect(calls[3]!.params).toMatchObject({ format: 'jpeg', quality: 85 });
    expect(fs.readdirSync(path.join(dir, '出'))).toEqual(['拼.png']);
    await expect(writeGrid({ tiles: [{ file: path.join(dir, '没有.png'), name: '乙' }] }, out, backend)).rejects.toThrow(/不在/);
    // 接触表分页：一页放得下就不编号，标题只在分页时带第几页
    const tiles = (n: number) => Array.from({ length: n }, (_, i) => ({ file: img, name: `格${i}` }));
    expect(await writeContactSheets(tiles(3), { dir, ext: 'jpg', title: '片' }, backend)).toEqual([path.join(dir, '00-接触表.jpg')]);
    expect(await writeContactSheets(tiles(21), { dir, ext: 'png' }, backend)).toEqual([path.join(dir, '00-接触表-1.png'), path.join(dir, '00-接触表-2.png')]);
    fs.rmSync(dir, { recursive: true });
  });
});
