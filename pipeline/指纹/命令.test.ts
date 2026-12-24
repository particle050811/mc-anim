// anim reuse 命令与四档放行端到端测试（不碰真数据、不开浏览器、用临时数据根与假渲染后端）：
// 覆盖 CLI 参数解析（--accept-within-threshold、--help、非法参数）、四档裁决（一样/微差自动放行、阈值内默认待确认与显式放行、超阈值一律拒认）、
// 终端详细差值与 anim still --vs 复查命令输出、以及段签 reuse 的持久化记录。
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { encode } from 'fast-png';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { RunRecord } from '../运行记录/记录.ts';
import type { SegInfo } from '../清单/清单.ts';
import type { FingerprintItem, SegFingerprint } from './指纹.ts';

const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-指纹命令测试-'));
process.env.ANIM_DATA = dataRoot;
const work = '测试作品';
const workRootDir = path.join(dataRoot, '假作品');
fs.mkdirSync(workRootDir, { recursive: true });

const fingerprintOf = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

const makePatchPng = (w: number, h: number, patch?: { x: number; y: number; pw: number; ph: number; delta: number }) => {
  const data = new Uint8Array(w * h * 3).fill(100);
  if (patch) {
    for (let y = patch.y; y < patch.y + patch.ph; y++) {
      for (let x = patch.x; x < patch.x + patch.pw; x++) {
        data[(y * w + x) * 3] = Math.max(0, Math.min(255, 100 + patch.delta));
      }
    }
  }
  return Buffer.from(encode({ width: w, height: h, data, channels: 3, depth: 8 }));
};

const basePng = makePatchPng(64, 64);
const microPng = makePatchPng(64, 64, { x: 0, y: 0, pw: 16, ph: 16, delta: 2 }); // 档 2：maxDiff = 2，容差内
const withinGlancePng = makePatchPng(64, 64, { x: 0, y: 0, pw: 16, ph: 16, delta: 8 }); // 档 3：maxDiff = 8，block16 = 8（看一眼）
const rejectedPng = makePatchPng(64, 64, { x: 0, y: 0, pw: 16, ph: 16, delta: 12 }); // 档 4：block16 = 12 > 10（变了）

const sourceCommitHash = '11223344556677889900aabbccddeeff00112233';

const state = vi.hoisted(() => ({
  segments: [] as SegInfo[],
  sourceRenders: [] as number[][],
  currentSources: new Map<string, string>(),
  newFingerprintBySeg: new Map<string, SegFingerprint>(),
  oldFingerprintBySeg: new Map<string, string>(),
  oldPngBySegFrame: new Map<string, Buffer>(),
  newPngBySegFrame: new Map<string, Buffer>(),
}));

vi.mock('../环境/作品.ts', async (actual) => ({
  ...(await actual<typeof import('../环境/作品.ts')>()),
  workName: () => work,
  workRoot: () => workRootDir,
  listWorks: () => new Map([[work, workRootDir]]),
}));

vi.mock('../清单/清单.ts', async (actual) => ({
  ...(await actual<typeof import('../清单/清单.ts')>()),
  loadAllSegments: async () => state.segments,
  selectSegs: async (selectors: string[]) => state.segments.filter((s) => selectors.includes(s.key)),
}));

vi.mock('../段框架/自动.ts', () => ({
  runCuesBeforeRender: async () => ({}),
  checkSelectedSegCues: () => {},
}));

vi.mock('../环境/开worktree.ts', () => ({
  openTempCheckout: async (commit: string) => ({ dir: path.join(dataRoot, `假检出-${commit.slice(0, 8)}`), close: () => {} }),
}));

vi.mock('../验收/旧帧摘要.ts', async (actual) => ({
  ...(await actual<typeof import('../验收/旧帧摘要.ts')>()),
  readSourceFingerprints: () => state.currentSources,
}));

vi.mock('../验收/旧代码出帧.ts', async (actual) => ({
  ...(await actual<typeof import('../验收/旧代码出帧.ts')>()),
  findRenderSource: (segKey: string) => ({
    source: { commit: sourceCommitHash, fingerprint: state.oldFingerprintBySeg.get(segKey)!, via: '指纹记录' },
  }),
  commitExists: () => true,
  renderOldFrames: async (_checkoutDir: string, _work: string, segKeys: readonly string[], frames: readonly number[], imageDir: string, hashesOnly = false) => {
    state.sourceRenders.push([...frames]);
    fs.mkdirSync(imageDir, { recursive: true });
    const out = new Map<string, import('../验收/旧代码出帧.ts').OldFrames>();
    for (const segKey of segKeys) {
      const pngMap = new Map<number, string>();
      const hashes: string[] = [];
      for (const f of frames) {
        const file = path.join(imageDir, `${segKey}-${f}.png`);
        const buf = state.oldPngBySegFrame.get(`${segKey}:${f}`) ?? basePng;
        hashes.push(crypto.createHash('sha256').update(buf).digest('hex'));
        if (hashesOnly) continue;
        fs.writeFileSync(file, buf);
        pngMap.set(f, file);
      }
      out.set(segKey, { fingerprint: state.oldFingerprintBySeg.get(segKey)!, commitText: sourceCommitHash, png: pngMap, hashes });
    }
    return out;
  },
}));

vi.mock('../渲/段产物.ts', async (actual) => {
  const real = await actual<typeof import('../渲/段产物.ts')>();
  return {
    ...real,
    segmentProducts: async (_all: unknown, segs: readonly SegInfo[]) =>
      segs.map((s) => {
        const fp = state.newFingerprintBySeg.get(s.key)!;
        return {
          segment: s,
          pictureFingerprint: fp,
          soundFingerprint: fp,
          画面: real.segPicturePath(s.key, fp.fingerprint, work),
          sound: real.segSoundPath(s.key, fp.fingerprint, work),
          outputFrames: 48,
          outputStartFrame: 0,
          params: { inputProps: { level: '视频', outputFps: 60 } },
        };
      }),
  };
});

vi.mock('../渲/渲.ts', async (actual) => ({
  ...(await actual<typeof import('../渲/渲.ts')>()),
  missingLocalTerrain: () => null,
  findComposition: (_h: unknown, seg: SegInfo) => ({ id: seg.key }),
  renderFramesSamePage: async (_h: unknown, comp: { id: string }, frames: readonly number[], opts: { onFrame: (png: Buffer, f: number) => void }) => {
    for (const f of frames) {
      const buf = state.newPngBySegFrame.get(`${comp.id}:${f}`) ?? basePng;
      opts.onFrame(buf, f);
    }
  },
}));

vi.mock('../渲/地形注入.ts', () => ({ segRenderEnv: () => ({}) }));
vi.mock('../渲/加载计划.ts', () => ({ withPagePlan: async (_s: unknown, env: unknown) => env }));
vi.mock('../渲/地形用量.ts', () => ({ recordMeasuredFrames: async () => {} }));
vi.mock('../渲/求解缓存收集.ts', () => ({ waitSolveCacheWrites: async () => {} }));
vi.mock('../运行记录/渲染明细.ts', () => ({
  DetailCollector: class {
    async pack<T>(fn: () => Promise<T>) {
      return fn();
    }
    frameDone() {}
    async writeOut() {}
  },
}));

const { fakeBackend } = await import('../渲/假后端.ts');
vi.mock('../渲/后端.ts', async (actual) => ({
  ...(await actual<typeof import('../渲/后端.ts')>()),
  realBackend: fakeBackend().backend,
}));

const { config } = await import('../环境/配置.ts');
const { runCapture, runCaptureBytes } = await import('../环境/子进程.ts');
const { runBundledFfmpeg } = await import('../渲/自带ffmpeg.ts');
const { writeFingerprint } = await import('../渲/母版.ts');
const { segPicturePath, segSoundPath } = await import('../渲/段产物.ts');
const { readSegStamp } = await import('../验收/段签.ts');
const { comparePng, findOldVersion, pickFrames } = await import('../验收/认指纹.ts');
const { UsageError } = await import('../cli/参数.ts');
const { commandHelp, runCommandLine } = await import('../cli/路由.ts');
const { fingerprintCommands, runFingerprintAccept, applyReuseVerdict } = await import('./命令.ts');

const threshold = { block8Threshold: 24, block16Threshold: 10, block64Threshold: 4, glanceThreshold: 6 };

const makeItems = (codeRootVal: string): FingerprintItem => ({
  code: { pictureRoot: codeRootVal, segmentRoot: 'b', settingsRoot: 'c', shellRoot: 'd' },
  terrain: {},
  renderSettings: { inputProps: { level: '视频', outputFps: 60 }, codec: 'h264', crf: 18, scale: 3, gl: 'angle', muted: false, audioCodec: 'pcm-16', sec: 0.8, width: 64, height: 36 },
  dependencyVersions: { three: '0.186.1' },
  bundleRules: { tsconfig: 't', 'pipeline/资产/webpack.ts': 'w', 'pipeline/资产/ogg解码.cjs': 'o' },
  platform: 'darwin-arm64',
});

const makeSegFp = (segKey: string, seed: string): SegFingerprint => ({
  segment: segKey,
  fingerprint: fingerprintOf(`${segKey}:${seed}`),
  algorithm: 'merkle-v1',
  items: makeItems(seed),
  detail: { modules: {}, asset: {} },
});

const makeRunRecord = () => {
  const logs: { level: string; text: string }[] = [];
  return {
    logs,
    stage: [],
    artifacts: [] as string[],
    log: (level: string, text: string) => logs.push({ level, text }),
  } as unknown as RunRecord & { logs: { level: string; text: string }[] };
};

let sampleVideoPath = '';
let sampleWavPath = '';

const seedOldSlice = (segKey: string, seed: string) => {
  const fp = makeSegFp(segKey, seed);
  const mp4 = segPicturePath(segKey, fp.fingerprint, work);
  const wav = segSoundPath(segKey, fp.fingerprint, work);
  fs.mkdirSync(path.dirname(mp4), { recursive: true });
  fs.copyFileSync(sampleVideoPath, mp4);
  fs.copyFileSync(sampleWavPath, wav);
  writeFingerprint(fp, path.dirname(mp4), { commit: sourceCommitHash, dirty: false });
  return fp;
};

const makeSegInfo = (key: string): SegInfo => ({ key, segmentName: key, 章: 6, serial: null, segment: { frameCount: 48, fps: 24, width: 64, height: 64 } } as unknown as SegInfo);

beforeAll(async () => {
  const sampleDir = path.join(dataRoot, '样例');
  fs.mkdirSync(sampleDir, { recursive: true });
  sampleVideoPath = path.join(sampleDir, '切片.mp4');
  sampleWavPath = path.join(sampleDir, '声音.wav');
  const pngStream = runCaptureBytes([
    config('ffmpeg'), '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=64x36:rate=24:duration=2',
    '-f', 'image2pipe', '-c:v', 'png', '-',
  ]);
  await runBundledFfmpeg(['-v', 'error', '-y', '-r', '24', '-f', 'image2pipe', '-vcodec', 'png', '-i', '-', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', sampleVideoPath], pngStream);
  runCapture([config('ffmpeg'), '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:a', 'pcm_s16le', '-ac', '2', sampleWavPath]);
});

afterAll(() => fs.rmSync(dataRoot, { recursive: true, force: true }));

describe('anim reuse CLI 参数与帮助', () => {
  it('--help 列出 --accept-within-threshold 与四档说明；缺参数或未知参数报 UsageError', async () => {
    const help = commandHelp(fingerprintCommands.reuse!);
    expect(help).toContain('--accept-within-threshold');
    expect(help).toContain('微差');
    expect(help).toContain('块差阈值内');

    const printed: string[] = [];
    const code = await runCommandLine(['reuse', '--help'], {
      commandTable: fingerprintCommands,
      output: { log: (s) => printed.push(s), error: () => {} },
    });
    expect(code).toBe(0);
    expect(printed.join('\n')).toContain('--accept-within-threshold');

    const rec = makeRunRecord();
    await expect(fingerprintCommands.reuse!.跑(['--reason', '搬函数'], rec)).rejects.toThrow(UsageError);
    await expect(fingerprintCommands.reuse!.跑(['段甲'], rec)).rejects.toThrow(UsageError);
    await expect(fingerprintCommands.reuse!.跑(['段甲', '--reason', '搬函数', '--sample', '1'], rec)).rejects.toThrow(UsageError);
    await expect(fingerprintCommands.reuse!.跑(['段甲', '--reason', '搬函数', '--unknown-flag'], rec)).rejects.toThrow(UsageError);
  });
});

describe('applyReuseVerdict 单段四档裁决', () => {
  it('覆盖档 1/档 2 自动放行、档 3 默认待确认与显式放行、档 4 永远拒认及复查命令', async () => {
    const segKey = '单段-四档';
    const oldFp = seedOldSlice(segKey, '旧');

    const prepare = async (newSeed: string) => {
      const newFp = makeSegFp(segKey, newSeed);
      const { oldVersion } = await findOldVersion(segKey, newFp, { frameCount: 48, waitGate: async () => {}, work });
      expect(oldVersion!.segStamp.reuse?.origRender ?? oldVersion!.fingerprint).toBe(oldFp.fingerprint);
      return { newFp, oldVersion: oldVersion! };
    };

    // 档 1：精确一致（一样）自动放行，不写 diff
    const exactCase = await prepare('新-精确');
    const exactOut = applyReuseVerdict({
      segKey,
      frames: [0, 47],
      frameCompares: [comparePng(0, basePng, basePng, threshold), comparePng(47, basePng, basePng, threshold)],
      oldVersion: exactCase.oldVersion,
      artifacts: { pictureFingerprint: exactCase.newFp, soundFingerprint: exactCase.newFp },
      sourceCommit: sourceCommitHash,
      commit: 'head-commit',
      reason: '搬函数',
      level: '视频',
      acceptWithinThreshold: false,
      timeNote: '耗时测试',
      work,
    });
    expect(exactOut.status).toBe('accepted');
    expect(exactOut.message).toContain('逐像素一样');
    const exactStamp = readSegStamp(segKey, exactCase.newFp.fingerprint, work)!;
    expect(exactStamp.reuse?.tier).toBe('一样');
    expect(exactStamp.reuse?.diff).toBeUndefined();

    // 档 2：微差自动放行，打印详细差值并落盘段签 reuse.tier + reuse.diff
    const microCase = await prepare('新-微差');
    const microOut = applyReuseVerdict({
      segKey,
      frames: [0, 47],
      frameCompares: [comparePng(0, basePng, basePng, threshold), comparePng(47, microPng, basePng, threshold)],
      oldVersion: microCase.oldVersion,
      artifacts: { pictureFingerprint: microCase.newFp, soundFingerprint: microCase.newFp },
      sourceCommit: sourceCommitHash,
      commit: 'head-commit',
      reason: '着色器舍入',
      level: '视频',
      acceptWithinThreshold: false,
      timeNote: '耗时测试',
      work,
    });
    expect(microOut.status).toBe('accepted');
    expect(microOut.message).toContain('微差');
    expect(microOut.message).toContain('最差第 47 帧');
    expect(microOut.message).toContain('16×16');
    const microStamp = readSegStamp(segKey, microCase.newFp.fingerprint, work)!;
    expect(microStamp.reuse).toMatchObject({ tier: '微差', diff: { worstFrame: 47, maxDiff: 2, blockVerdict: '容差内' } });
    expect(microStamp.reuse?.acceptedWithinThreshold).toBeUndefined();

    // 档 3：默认不登记，给可批量确认提示、最差帧差值、anim still --vs 复查命令
    const withinCase = await prepare('新-阈值内');
    const withinCompares = [comparePng(0, basePng, basePng, threshold), comparePng(47, withinGlancePng, basePng, threshold)];
    const withinDefault = applyReuseVerdict({
      segKey,
      frames: [0, 47],
      frameCompares: withinCompares,
      oldVersion: withinCase.oldVersion,
      artifacts: { pictureFingerprint: withinCase.newFp, soundFingerprint: withinCase.newFp },
      sourceCommit: sourceCommitHash,
      commit: 'head-commit',
      reason: '光影微调',
      level: '视频',
      acceptWithinThreshold: false,
      timeNote: '耗时测试',
      work,
    });
    expect(withinDefault.status).toBe('pending_confirm');
    expect(withinDefault.message).toContain('块差阈值内（可批量确认');
    expect(withinDefault.message).toContain('看一眼');
    expect(withinDefault.message).toContain(`anim still ${segKey} 47 --vs ${sourceCommitHash.slice(0, 12)}`);
    expect(withinDefault.message).toContain('--accept-within-threshold');
    expect(readSegStamp(segKey, withinCase.newFp.fingerprint, work)).toBeNull();

    // 档 3 带 --accept-within-threshold 放行并落盘
    const withinAccepted = applyReuseVerdict({
      segKey,
      frames: [0, 47],
      frameCompares: withinCompares,
      oldVersion: withinCase.oldVersion,
      artifacts: { pictureFingerprint: withinCase.newFp, soundFingerprint: withinCase.newFp },
      sourceCommit: sourceCommitHash,
      commit: 'head-commit',
      reason: '光影微调',
      level: '视频',
      acceptWithinThreshold: true,
      timeNote: '耗时测试',
      work,
    });
    expect(withinAccepted.status).toBe('accepted');
    expect(withinAccepted.message).toContain('--accept-within-threshold');
    const withinStamp = readSegStamp(segKey, withinCase.newFp.fingerprint, work)!;
    expect(withinStamp.reuse).toMatchObject({ tier: '阈值内', acceptedWithinThreshold: true, diff: { worstFrame: 47, maxDiff: 8, block16: 8, blockVerdict: '看一眼' } });

    // 档 4：即使带 --accept-within-threshold 也一律拒认
    const rejectedCase = await prepare('新-超阈值');
    const rejectedOut = applyReuseVerdict({
      segKey,
      frames: [0, 47],
      frameCompares: [comparePng(0, basePng, basePng, threshold), comparePng(47, rejectedPng, basePng, threshold)],
      oldVersion: rejectedCase.oldVersion,
      artifacts: { pictureFingerprint: rejectedCase.newFp, soundFingerprint: rejectedCase.newFp },
      sourceCommit: sourceCommitHash,
      commit: 'head-commit',
      reason: '绝不能认',
      level: '视频',
      acceptWithinThreshold: true,
      timeNote: '耗时测试',
      work,
    });
    expect(rejectedOut.status).toBe('rejected');
    expect(rejectedOut.message).toContain('一律拒认');
    expect(rejectedOut.message).toContain(`anim still ${segKey} 47 --vs ${sourceCommitHash.slice(0, 12)}`);
    expect(readSegStamp(segKey, rejectedCase.newFp.fingerprint, work)).toBeNull();
  });
});

describe('runFingerprintAccept 与 reuse 命令完整编排', () => {
  it('旧图已就绪时少量差图在渲染票内核完，差图多时单独占短活位', async () => {
    for (const n of [1, 2, 3]) {
      const seg = makeSegInfo(`段-判差${n}`);
      const old = seedOldSlice(seg.key, '旧');
      const next = makeSegFp(seg.key, '新');
      state.segments = [seg];
      state.oldFingerprintBySeg.set(seg.key, old.fingerprint);
      state.newFingerprintBySeg.set(seg.key, next);
      // 先备好段签，免得把派生段签的短活票算进图像对比。
      await findOldVersion(seg.key, next, { frameCount: 48, waitGate: async () => {}, work });
      for (const f of pickFrames(48, 4).slice(0, n)) state.newPngBySegFrame.set(`${seg.key}:${f}`, microPng);
      const { backend, tickets } = fakeBackend();
      const code = await runFingerprintAccept([seg], { reason: '核对解码', sampleCount: 4, viewOnly: false, runRecord: makeRunRecord(), backend });
      expect(code).toBe(0);
      expect(readSegStamp(seg.key, next.fingerprint, work)?.reuse?.tier).toBe('微差');
      expect(tickets.map((t) => t.gate)).toEqual(n <= 2 ? ['render'] : ['render', 'short']);
    }
  });

  it('四段混合跑：默认放行档 1/2、拦下档 3/4；加 --accept-within-threshold 放行档 3 但仍拒认档 4', async () => {
    const segExact = makeSegInfo('段-精确');
    const segMicro = makeSegInfo('段-微差');
    const segWithin = makeSegInfo('段-阈值内');
    const segReject = makeSegInfo('段-超阈值');
    state.segments = [segExact, segMicro, segWithin, segReject];

    for (const s of state.segments) {
      const oldFp = seedOldSlice(s.key, 'v1');
      state.oldFingerprintBySeg.set(s.key, oldFp.fingerprint);
      state.newFingerprintBySeg.set(s.key, makeSegFp(s.key, 'v2'));
      state.oldPngBySegFrame.set(`${s.key}:0`, basePng);
      state.oldPngBySegFrame.set(`${s.key}:47`, basePng);
      state.newPngBySegFrame.set(`${s.key}:0`, basePng);
    }
    state.newPngBySegFrame.set('段-精确:47', Buffer.from(basePng));
    state.newPngBySegFrame.set('段-微差:47', microPng);
    state.newPngBySegFrame.set('段-阈值内:47', withinGlancePng);
    state.newPngBySegFrame.set('段-超阈值:47', rejectedPng);

    // 1. 默认跑四段：放行 精确 + 微差，拦截 阈值内 + 超阈值，退出码 1
    const rec1 = makeRunRecord();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      state.sourceRenders.length = 0;
      const code1 = await runFingerprintAccept(state.segments, { reason: '重构', sampleCount: 2, viewOnly: false, runRecord: rec1, backend: fakeBackend().backend });
      expect(code1).toBe(1);
      // 初次核对的小批次直接留图。即使三种不同程度的像素差同时出现，也只跑一次旧代码。
      expect(state.sourceRenders).toEqual([[0, 47]]);
      expect(readSegStamp('段-精确', state.newFingerprintBySeg.get('段-精确')!.fingerprint, work)?.reuse?.tier).toBe('一样');
      expect(readSegStamp('段-微差', state.newFingerprintBySeg.get('段-微差')!.fingerprint, work)?.reuse).toMatchObject({ tier: '微差', diff: { maxDiff: 2, worstFrame: 47 } });
      expect(readSegStamp('段-阈值内', state.newFingerprintBySeg.get('段-阈值内')!.fingerprint, work)).toBeNull();
      expect(readSegStamp('段-超阈值', state.newFingerprintBySeg.get('段-超阈值')!.fingerprint, work)).toBeNull();

      const allErrors = rec1.logs.map((l) => l.text).join('\n');
      expect(allErrors).toContain('段-阈值内');
      expect(allErrors).toContain('块差阈值内（可批量确认');
      expect(allErrors).toContain(`anim still 段-阈值内 47 --vs ${sourceCommitHash.slice(0, 12)}`);
      expect(allErrors).toContain('段-超阈值');
      expect(allErrors).toContain('一律拒认');
      expect(allErrors).toContain(`anim still 段-超阈值 47 --vs ${sourceCommitHash.slice(0, 12)}`);

      const stdout1 = logSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(stdout1).toContain('其中 1 段在块差阈值内待确认（段-阈值内）');

      // 2. 通过 CLI 命令带 --accept-within-threshold 批量确认 档 3：返回退出码 0，段签持久化
      const rec2 = makeRunRecord();
      const code2 = await fingerprintCommands.reuse!.跑(['段-阈值内', '--reason', '复查后确认', '--sample', '2', '--accept-within-threshold'], rec2);
      expect(code2).toBe(0);
      expect(readSegStamp('段-阈值内', state.newFingerprintBySeg.get('段-阈值内')!.fingerprint, work)?.reuse).toMatchObject({
        tier: '阈值内',
        acceptedWithinThreshold: true,
        diff: { worstFrame: 47, maxDiff: 8, block16: 8, blockVerdict: '看一眼' },
      });

      // 3. 通过 CLI 命令带 --accept-within-threshold 尝试放行 档 4：依然拒认、返回退出码 1、不落盘段签
      const rec3 = makeRunRecord();
      const code3 = await fingerprintCommands.reuse!.跑(['段-超阈值', '--reason', '尝试强认', '--sample', '2', '--accept-within-threshold'], rec3);
      expect(code3).toBe(1);
      expect(readSegStamp('段-超阈值', state.newFingerprintBySeg.get('段-超阈值')!.fingerprint, work)).toBeNull();
      expect(rec3.logs.map((l) => l.text).join('\n')).toContain('一律拒认');
    } finally {
      logSpy.mockRestore();
    }
  });
});

it('连续重构只复用旧源帧，换帧、换指纹、强制复核或新图有差就取整批旧图', async () => {
  const seg = makeSegInfo('段-连续重构');
  state.segments = [seg];
  const original = seedOldSlice(seg.key, 'v1');
  state.oldFingerprintBySeg.set(seg.key, original.fingerprint);
  state.currentSources.set(seg.key, original.fingerprint);
  const run = async (version: string, sampleCount = 2, freshSource = false) => {
    state.sourceRenders.length = 0;
    state.newFingerprintBySeg.set(seg.key, makeSegFp(seg.key, version));
    return runFingerprintAccept([seg], { reason: '重构', sampleCount, freshSource, viewOnly: false, runRecord: makeRunRecord(), backend: fakeBackend().backend });
  };
  expect(await run('v2')).toBe(0);
  expect(state.sourceRenders).toEqual([[0, 47]]);
  expect(await run('v3')).toBe(0);
  expect(readSegStamp(seg.key, makeSegFp(seg.key, 'v3').fingerprint, work)?.reuse?.sourceProofHit).toBe(true);
  expect(state.sourceRenders).toEqual([]);
  expect(await run('v4', 2, true)).toBe(0);
  expect(state.sourceRenders).toEqual([[0, 47]]);
  state.currentSources.set(seg.key, '不匹配');
  expect(await run('v5')).toBe(0);
  expect(state.sourceRenders).toEqual([[0, 47]]);
  state.currentSources.set(seg.key, original.fingerprint);
  state.newPngBySegFrame.set(seg.key + ':47', rejectedPng);
  expect(await run('v6')).toBe(1);
  expect(state.sourceRenders).toEqual([[0, 47]]);
  expect(readSegStamp(seg.key, makeSegFp(seg.key, 'v6').fingerprint, work)).toBeNull();
  state.newPngBySegFrame.delete(seg.key + ':47');
  expect(await run('v7', 3)).toBe(0);
  expect(state.sourceRenders[0]).toHaveLength(3);
});
