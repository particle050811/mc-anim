// gh 一律是假的（capture、run 里按命令答），不碰真 GitHub；tar 用本机真的，核打出来的包里有什么。
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyUpload, formatPlan, planUpload, tarCommand, type Captured, type UploadDeps, type UploadInput } from './上传.ts';

let root: string;
const work = '应力转动';
const folderName = '1206-0702-古城激战';
const full = 'b877ea5dfe024f50e55dd61b20368042682b31c7';
const log = `# 应力转动 发布记录\n\n## ${folderName}（最新）\n\n- 内容：古城一战重剪。\n- 代码：main \`b877ea5d\`（合并 古城重排）。\n- GitHub 留存：成片的 Release 还没挂（要用户点头）。\n\n## 1205-1048-古城一战\n\n- 内容：y\n`;
const sha = (s: string | Buffer) => crypto.createHash('sha256').update(s).digest('hex');

const folder = () => path.join(root, '发布', work, folderName);
const setup = () => {
  fs.mkdirSync(folder(), { recursive: true });
  fs.writeFileSync(path.join(folder(), '成片-60帧-3840x2160.mp4'), '成片');
  fs.writeFileSync(path.join(folder(), '封面-1920x1080.png'), '封面');
  fs.writeFileSync(path.join(folder(), '标题和简介.md'), '简介');
  fs.writeFileSync(path.join(folder(), '.DS_Store'), 'finder');
  fs.writeFileSync(path.join(root, '发布', work, '00-说明.md'), log);
};

type Fake = { onGithub?: boolean; releaseExists?: boolean; digest?: (tarSha: string) => string; violations?: string[] };
const fakeDeps = (f: Fake = {}) => {
  const calls: string[][] = [];
  const tarListing: string[] = [];
  let created = false;
  const capture = (cmd: readonly string[]): Captured => {
    const c = cmd.join(' ');
    if (c.startsWith('git rev-parse --verify --quiet b877ea5d')) return { exitCode: 0, stdout: `${full}\n`, stderr: '' };
    if (c.startsWith('git rev-parse')) return { exitCode: 1, stdout: '', stderr: '' };
    if (c.startsWith('git log -1 --format=%s')) return { exitCode: 0, stdout: '合并 古城重排：说明\n', stderr: '' };
    if (c.startsWith('gh api repos/particle050811/mc-anim/commits/')) return f.onGithub === false ? { exitCode: 1, stdout: '', stderr: `gh: No commit found for SHA: ${full} (HTTP 422)` } : { exitCode: 0, stdout: `${full}\n`, stderr: '' };
    if (c.startsWith('gh release view film-yinglizhuandong-1206-0702') && c.includes('url,assets')) {
      const tar = path.join(root, 'run', '暂存', '成片发布', 'film-yinglizhuandong-1206-0702.tar');
      const bytes = fs.readFileSync(tar);
      return { exitCode: 0, stdout: JSON.stringify({ url: 'https://github.com/particle050811/mc-anim/releases/tag/film-yinglizhuandong-1206-0702', assets: [{ name: 'film-yinglizhuandong-1206-0702.tar', size: bytes.length, digest: (f.digest ?? ((s) => `sha256:${s}`))(sha(bytes)) }] }), stderr: '' };
    }
    if (c.startsWith('gh release view')) return f.releaseExists || created ? { exitCode: 0, stdout: 'https://github.com/x\n', stderr: '' } : { exitCode: 1, stdout: '', stderr: 'release not found\n' };
    throw new Error(`测试没料到的命令：${c}`);
  };
  const deps: UploadDeps = {
    capture,
    run: async (cmd, env = {}) => {
      calls.push([...cmd]);
      if (cmd[0] === 'tar') {
        execFileSync(cmd[0], cmd.slice(1), { env: { ...process.env, ...env } });
        tarListing.push(...execFileSync('tar', ['-tf', cmd[cmd.indexOf('-cf') + 1]!], { encoding: 'utf8' }).split('\n').filter(Boolean));
      } else if (cmd[0] === 'gh' && cmd[1] === 'release' && cmd[2] === 'create') created = true;
      else throw new Error(`测试没料到的命令：${cmd.join(' ')}`);
    },
    sha256: async (file) => sha(fs.readFileSync(file)),
    assetCheck: async () => ({ violations: f.violations ?? [], infos: ['随发布：49 段要的 873 件字节和发布锁对得上'] }),
    probeVideo: () => ({ width: 3840, height: 2160, fps: 60, frameCount: 5181 }),
    log: () => {},
  };
  return { deps, calls, tarListing };
};

const input = (o: Partial<UploadInput> = {}): UploadInput => ({
  folder: folder(),
  work,
  dataRoot: root,
  releaseManifest: { repo: 'particle050811/mc-anim', label: 'assets-v1', segment: ['全部'], filmTag: 'film-yinglizhuandong' },
  head: full,
  inMainCheckout: true,
  ...o,
});

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), '上传-'));
  setup();
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('anim release upload 预演', () => {
  it('tag、标题、完整 sha 的 target、--latest=false、每个文件的 sha256（不含 .DS_Store）', async () => {
    const { deps, calls } = fakeDeps();
    const p = await planUpload(input(), deps);
    expect(p.blockers).toEqual([]);
    expect(p).toMatchObject({ tag: 'film-yinglizhuandong-1206-0702', title: '应力转动 · 1206-0702-古城激战', tarName: 'film-yinglizhuandong-1206-0702.tar', target: full, commit: full });
    expect(p.files.map((x) => x.name)).toEqual(['封面-1920x1080.png', '成片-60帧-3840x2160.mp4', '标题和简介.md']);
    expect(p.notes).toContain(`${sha('成片')}  成片-60帧-3840x2160.mp4`);
    expect(p.notes).toContain(`成片对应的代码是 ${full}（合并 古城重排）。`);
    expect(p.notes).toContain('- 成片：60 帧，3840×2160，86.35 秒（5181 帧）。');
    expect(p.createCommand).toEqual(['gh', 'release', 'create', p.tag, p.tarPath, '--repo', 'particle050811/mc-anim', '--title', p.title, '--notes-file', p.notesPath, '--target', full, '--latest=false']);
    expect(p.tarEnv).toEqual({ COPYFILE_DISABLE: '1' });
    expect(p.tarCommand).toEqual(tarCommand(p.tarPath, path.dirname(folder()), folderName).cmd);
    expect(p.tarCommand).toEqual(expect.arrayContaining(['--exclude', '.DS_Store']));
    expect(/^[\x21-\x7e]+$/.test(p.tarName)).toBe(true);
    // 预演只查不做
    expect(calls).toEqual([]);
    const preview = formatPlan(p, false).join('\n');
    expect(preview).toContain('只读');
    expect(preview).toContain('本版授权');
    expect(preview).not.toContain('每次先问用户');
    expect(preview).toMatch(/预演[\s\S]*--latest=false[\s\S]*✓ check assets --release/);
  });

  it('提交 GitHub 上没有就挂 main、说明里写实际的提交；--commit 覆盖 00-说明 的', async () => {
    const p = await planUpload(input(), fakeDeps({ onGithub: false }).deps);
    expect(p.target).toBe('main');
    expect(p.createCommand).toEqual(expect.arrayContaining(['--target', 'main']));
    expect(p.notes).toContain(`成片对应的代码是 ${full}（合并 古城重排）；这个提交 GitHub 上还没有，tag 先挂在 main。`);
    expect(p.warnings.join()).toMatch(/还没有.*先挂 main/);
    const bad = await planUpload(input({ commit: 'deadbeef' }), fakeDeps().deps);
    expect(bad.blockers.join()).toMatch(/认不出提交 deadbeef/);
  });

  it('Release 撞名、发布锁对不上、00-说明 没这一条、没写 filmTag 都拦；「（待填）」没填只提醒', async () => {
    expect((await planUpload(input(), fakeDeps({ releaseExists: true }).deps)).blockers.join()).toMatch(/已经有了/);
    expect((await planUpload(input(), fakeDeps({ violations: ['发布锁少 1 件字节'] }).deps)).blockers.join()).toMatch(/check assets --release（应力转动）：发布锁少 1 件字节/);
    expect((await planUpload(input({ releaseManifest: { repo: 'particle050811/mc-anim', label: 'assets-v1', segment: ['全部'] } }), fakeDeps().deps)).blockers.join()).toMatch(/filmTag/);
    fs.writeFileSync(path.join(root, '发布', work, '00-说明.md'), log.replace('- 内容：古城一战重剪。', '- 内容：（待填）'));
    expect((await planUpload(input(), fakeDeps().deps)).warnings.join()).toMatch(/1 处「（待填）」/);
    fs.writeFileSync(path.join(root, '发布', work, '00-说明.md'), '# 记录\n');
    const p = await planUpload(input(), fakeDeps().deps);
    expect(p.blockers.join()).toMatch(/没有「## 1206-0702-古城激战」/);
    await expect(applyUpload(p, fakeDeps().deps)).rejects.toThrow(/不建 Release/);
  });
});

describe('anim release upload --apply（假 gh）', () => {
  it('打 tar（夹是顶层目录、没有 .DS_Store 和 ._）→ 建 Release → 核 digest → 地址写回 00-说明 → 删本地 tar', async () => {
    const { deps, calls, tarListing } = fakeDeps();
    const p = await planUpload(input(), deps);
    const r = await applyUpload(p, deps);
    expect(calls.map((c) => c.slice(0, 3).join(' '))).toEqual([p.tarCommand.slice(0, 3).join(' '), 'gh release create']);
    expect(tarListing.map((x) => x.replace(/\/$/, '')).sort()).toEqual([folderName, ...['封面-1920x1080.png', '成片-60帧-3840x2160.mp4', '标题和简介.md'].map((n) => `${folderName}/${n}`)].sort());
    expect(r.url).toBe('https://github.com/particle050811/mc-anim/releases/tag/film-yinglizhuandong-1206-0702');
    const after = fs.readFileSync(path.join(root, '发布', work, '00-说明.md'), 'utf8');
    expect(after).toContain(`- GitHub 留存：${r.url} ，整个夹打成 \`film-yinglizhuandong-1206-0702.tar\`（sha256 \`${r.tarSha256}\`，和 Release 上的 digest 核过一致），tag 挂在 \`b877ea5d\`，不设 Latest。`);
    expect(after).not.toContain('还没挂');
    expect(after.replace(/- GitHub 留存：[^\n]*\n/, '')).toBe(log.replace(/- GitHub 留存：[^\n]*\n/, ''));
    expect(fs.existsSync(p.tarPath)).toBe(false);
    expect(fs.existsSync(p.notesPath)).toBe(false);
    // 挂过以后再预演就拦
    expect((await planUpload(input(), fakeDeps({ releaseExists: true }).deps)).blockers.join()).toMatch(/挂过了/);
  });

  it('Release 上的 digest 和本地对不上：报错，00-说明 不改，tar 留着', async () => {
    const { deps } = fakeDeps({ digest: () => `sha256:${'0'.repeat(64)}` });
    const p = await planUpload(input(), deps);
    await expect(applyUpload(p, deps)).rejects.toThrow(/对不上，00-说明 没改/);
    expect(fs.readFileSync(path.join(root, '发布', work, '00-说明.md'), 'utf8')).toBe(log);
    expect(fs.existsSync(p.tarPath)).toBe(true);
  });
});
