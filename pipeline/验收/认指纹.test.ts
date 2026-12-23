// 认指纹：抽哪几帧、哪些差异静帧证明不了、一帧四档判定（一样/像素同、微差、阈值内、不同）、段级聚合、
// 找旧版、登记沿用（克隆切片和 wav、照抄段签记 沿用 与分档差值、旧段签向后兼容、.指纹.json 记像素源头的提交；旧指纹的东西删了新指纹照用；cache gc 扫到的是这个指纹自己的切片）。
// 切片用 Remotion 自带的 ffmpeg 压，放在临时数据根里，不碰真数据，不开浏览器。
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { encode } from 'fast-png';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-认指纹测试-'));
process.env.ANIM_DATA = dataRoot;

const { config } = await import('../环境/配置.ts');
const { runCapture, runCaptureBytes } = await import('../环境/子进程.ts');
const { readSegStamp, segStampComplete, segStampFile, historyFileName, matchesMaster, matchesSlice } = await import('./段签.ts');
const { writeFingerprint, fingerprintHistory } = await import('../渲/母版.ts');
const { segPicturePath, segSoundPath, pairedSoundFingerprint } = await import('../渲/段产物.ts');
const { runBundledFfmpeg } = await import('../渲/自带ffmpeg.ts');
const { scanKey } = await import('../缓存/钉.ts');
const { MICRO_DIFF_MAX, pickFrames, stillCannotProve, comparePng, evaluateReuseFrames, recheckCommand, findOldVersion, registerReuse, hasNewFingerprint, soundInputsChanged } = await import('./认指纹.ts');
const { cloneFile } = await import('../环境/去重.ts');
type SegFingerprint = import('../指纹/指纹.ts').SegFingerprint;
type FingerprintItem = import('../指纹/指纹.ts').FingerprintItem;

const work = '测试作品';
const segKey = '核对-认指纹';
const threshold = { block8Threshold: 24, block16Threshold: 10, block64Threshold: 4, glanceThreshold: 6 };
const widthPx = 128;
const height = 72;
const sampleDir = path.join(dataRoot, '样例');
const fingerprintOf = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const letThrough = async () => {};

const makeFingerprintItems = (o: Partial<FingerprintItem> = {}): FingerprintItem => ({
  code: { pictureRoot: 'a', segmentRoot: 'b', settingsRoot: 'c', shellRoot: 'd' },
  terrain: {},
  renderSettings: { inputProps: { level: '视频', outputFps: 60 }, codec: 'h264', crf: 18, scale: 3, gl: 'angle', muted: false, audioCodec: 'pcm-16', sec: 0.8, width: 64, height: 36 },
  dependencyVersions: { three: '0.186.1' },
  bundleRules: { tsconfig: 't', 'pipeline/资产/webpack.ts': 'w', 'pipeline/资产/ogg解码.cjs': 'o' },
  platform: 'darwin-arm64',
  ...o,
});
const segmentFingerprint = (artifactName: string, code = artifactName): SegFingerprint => ({ segment: segKey, fingerprint: fingerprintOf(artifactName), algorithm: 'merkle-v1', items: makeFingerprintItems({ code: { pictureRoot: code, segmentRoot: 'b', settingsRoot: 'c', shellRoot: 'd' } }), detail: { modules: {}, asset: {} } });
/** 和 段产物 一样：声音和画面同一遍出，声音指纹就是画面指纹 */
const makeArtifact = (artifactName: string) => {
  const pictureFingerprint = segmentFingerprint(artifactName);
  const soundFingerprint = pairedSoundFingerprint(pictureFingerprint)!;
  return { pictureFingerprint: pictureFingerprint, soundFingerprint: pictureFingerprint, 画面: segPicturePath(segKey, pictureFingerprint.fingerprint, work), sound: segSoundPath(segKey, soundFingerprint, work) };
};

/** 源画面（无损 PNG 流）；单帧取第 n 帧，改 就在左上画一块红 */
const sourcePng = (n: number | null, drawBox = false) =>
  runCaptureBytes([
    config('ffmpeg'), '-v', 'error', '-f', 'lavfi', '-i', `testsrc2=size=${widthPx}x${height}:rate=24:duration=2`,
    ...(n === null ? [] : ['-vf', `select=eq(n\\,${n})${drawBox ? ',drawbox=x=0:y=0:w=24:h=24:color=red:t=fill' : ''}`, '-frames:v', '1']), '-f', 'image2pipe', '-c:v', 'png', '-',
  ]);

/** PNG 帧经 Remotion 的 ffmpeg、x264 CRF18 压成 mp4；配一份 wav；写 .指纹.json（不派生段签，找旧版 会补） */
const placeOldVersion = async (artifactName: string) => {
  const r = makeArtifact(artifactName);
  fs.mkdirSync(path.dirname(r.画面), { recursive: true });
  await runBundledFfmpeg(['-v', 'error', '-y', '-r', '24', '-f', 'image2pipe', '-vcodec', 'png', '-i', '-', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', r.画面], sourcePng(null));
  runCapture([config('ffmpeg'), '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:a', 'pcm_s16le', '-ac', '2', r.sound]);
  writeFingerprint(r.pictureFingerprint, path.dirname(r.画面));
  return r;
};

beforeAll(() => fs.mkdirSync(sampleDir, { recursive: true }));
afterAll(() => fs.rmSync(dataRoot, { recursive: true, force: true }));

describe('抽帧', () => {
  it('首、尾加中间均匀，共 n 帧；段比 n 短全取；少于 2 帧拒', () => {
    const f = pickFrames(188);
    expect(f).toHaveLength(12);
    expect(f[0]).toBe(0);
    expect(f.at(-1)).toBe(187);
    expect([...f].sort((a, b) => a - b)).toEqual(f);
    expect(pickFrames(5)).toEqual([0, 1, 2, 3, 4]);
    expect(pickFrames(47, 3)).toEqual([0, 23, 46]);
    expect(pickFrames(1, 2)).toEqual([0]);
    expect(() => pickFrames(10, 1)).toThrow();
  });
});

describe('静帧证明不了', () => {
  it('只改代码不拦；渲染设置、私有配乐、ogg 解码、缺字节拦', () => {
    expect(stillCannotProve(makeFingerprintItems(), makeFingerprintItems({ code: { pictureRoot: 'x', segmentRoot: 'b', settingsRoot: 'c', shellRoot: 'd' }, dependencyVersions: { three: '0.186.2' }, bundleRules: { ...makeFingerprintItems().bundleRules, 'pipeline/资产/webpack.ts': 'w2' } }))).toEqual([]);
    expect(stillCannotProve(makeFingerprintItems(), makeFingerprintItems({ renderSettings: { ...makeFingerprintItems().renderSettings, crf: 2 } }))[0]).toContain('crf');
    expect(stillCannotProve(makeFingerprintItems(), makeFingerprintItems({ privateMusic: { musicA: 'sha' } }))[0]).toContain('私有配乐');
    expect(stillCannotProve(makeFingerprintItems(), makeFingerprintItems({ bundleRules: { ...makeFingerprintItems().bundleRules, 'pipeline/资产/ogg解码.cjs': 'o2' } }))[0]).toContain('ogg解码');
    expect(stillCannotProve(makeFingerprintItems(), makeFingerprintItems({ 缺字节: ['甲'] }))[0]).toContain('缺字节');
  });

  it('声音能重混的段：私有配乐、ogg 解码不拦，别的照拦；不能重混的段看声音的输入变没变', () => {
    const soundOnly = makeFingerprintItems({ privateMusic: { musicA: 'sha' }, bundleRules: { ...makeFingerprintItems().bundleRules, 'pipeline/资产/ogg解码.cjs': 'o2' } });
    expect(stillCannotProve(makeFingerprintItems(), soundOnly)).toHaveLength(2);
    expect(stillCannotProve(makeFingerprintItems(), soundOnly, true)).toEqual([]);
    expect(stillCannotProve(makeFingerprintItems(), makeFingerprintItems({ 缺字节: ['甲'] }), true)).toHaveLength(1);
    const detail = (modules: Record<string, string>, asset: Record<string, string>) => ({ detail: { modules, asset } });
    const base = detail({ '段/甲/声音表.生成.ts': '1', '段/甲/画面.tsx': '1' }, { '音效/雷': '1', '贴图/雪': '1' });
    expect(soundInputsChanged(base, detail({ '段/甲/声音表.生成.ts': '1', '段/甲/画面.tsx': '2' }, { '音效/雷': '1', '贴图/雪': '2' }))).toBe(false);
    expect(soundInputsChanged(base, detail({ '段/甲/声音表.生成.ts': '2', '段/甲/画面.tsx': '1' }, { '音效/雷': '1', '贴图/雪': '1' }))).toBe(true);
    expect(soundInputsChanged(base, detail({ '段/甲/声音表.生成.ts': '1', '段/甲/画面.tsx': '1' }, { '音效/雷': '2', '贴图/雪': '1' }))).toBe(true);
  });
});

/** 造指定尺寸纯灰底 PNG，并在指定矩形内对通道 R 加上 delta（用于精确构造四档像素差与块平均差） */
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

describe('比一帧（四档判定）', () => {
  it('档 1（精确一致）：字节一样是一样；换压缩级别字节不同、像素一样是像素同', () => {
    const png = sourcePng(30);
    const same = comparePng(30, png, Buffer.from(png), threshold);
    expect(same.verdict).toBe('一样');
    expect(same.diff).toBeUndefined();

    const recompressed = runCaptureBytes([config('ffmpeg'), '-v', 'error', '-f', 'image2pipe', '-c:v', 'png', '-i', '-', '-compression_level', '0', '-f', 'image2pipe', '-c:v', 'png', '-'], { input: png });
    expect(recompressed.equals(png)).toBe(false);
    const pixelSame = comparePng(30, recompressed, png, threshold);
    expect(pixelSame.verdict).toBe('像素同');
    expect(pixelSame.diff?.maxDiff).toBe(0);
  });

  it('档 2（微差）：maxDiff <= 2 且块平均差在容差内判微差；若自定义门槛让块差进看一眼或变了则不落档 2', () => {
    const base = makePatchPng(64, 64);
    const micro1 = makePatchPng(64, 64, { x: 0, y: 0, pw: 16, ph: 16, delta: 1 });
    const micro2Full = makePatchPng(64, 64, { x: 0, y: 0, pw: 64, ph: 64, delta: MICRO_DIFF_MAX });

    const r1 = comparePng(10, micro1, base, threshold);
    expect(r1.verdict).toBe('微差');
    expect(r1.diff?.maxDiff).toBe(1);
    expect(r1.diff?.verdict).toBe('容差内');
    expect(r1.note).toContain('最大差 1 级');

    const r2 = comparePng(12, micro2Full, base, threshold);
    expect(r2.verdict).toBe('微差');
    expect(r2.diff?.maxDiff).toBe(2);
    expect(r2.diff?.block[16].差).toBe(2);
    expect(r2.diff?.block[64].差).toBe(2);

    // 严格自定义门槛：maxDiff === 2 但块差进入看一眼 -> 落档 3（阈值内）；超 block64Threshold -> 落档 4（不同）
    expect(comparePng(12, micro2Full, base, { ...threshold, glanceThreshold: 1.5 }).verdict).toBe('阈值内');
    expect(comparePng(12, micro2Full, base, { ...threshold, block64Threshold: 1.5 }).verdict).toBe('不同');
  });

  it('档 3（块差阈值内）：maxDiff > 2 且块差未判变了，细分容差内与看一眼', () => {
    const base = makePatchPng(64, 64);
    // 4×4 小块差 5 级：maxDiff = 5 > 2，16×16 块差 5*16/256 ≈ 0.31 <= 6（容差内）
    const withinNormal = comparePng(20, makePatchPng(64, 64, { x: 0, y: 0, pw: 4, ph: 4, delta: 5 }), base, threshold);
    expect(withinNormal.verdict).toBe('阈值内');
    expect(withinNormal.diff?.maxDiff).toBe(5);
    expect(withinNormal.diff?.verdict).toBe('容差内');

    // 16×16 块整体差 8 级：block16 = 8 (6 < 8 <= 10 看一眼)，block64 = 0.5 <= 4，block8 = 8 <= 24
    const withinGlance = comparePng(24, makePatchPng(64, 64, { x: 0, y: 0, pw: 16, ph: 16, delta: 8 }), base, threshold);
    expect(withinGlance.verdict).toBe('阈值内');
    expect(withinGlance.diff?.maxDiff).toBe(8);
    expect(withinGlance.diff?.verdict).toBe('看一眼');
  });

  it('档 4（超阈值拒认）：16×16 / 64×64 / 8×8 任一超门槛、大块改动、或解码/尺寸错误均判不同', () => {
    const base = makePatchPng(64, 64);
    // 16×16 超 10
    const over16 = comparePng(30, makePatchPng(64, 64, { x: 0, y: 0, pw: 16, ph: 16, delta: 11 }), base, threshold);
    expect(over16.verdict).toBe('不同');
    expect(over16.diff?.verdict).toBe('变了');
    expect(over16.note).toContain('16×16');

    // 仅 64×64 超 4（整帧偏 5 级：block16 = 5 <= 10，block8 = 5 <= 24，但 block64 = 5 > 4）
    const over64 = comparePng(31, makePatchPng(64, 64, { x: 0, y: 0, pw: 64, ph: 64, delta: 5 }), base, threshold);
    expect(over64.verdict).toBe('不同');
    expect(over64.diff?.block[64].差).toBe(5);

    // 仅 8×8 超 24（8×8 块差 25 级：block16 = 6.25 <= 10，block64 ≈ 0.39 <= 4，但 block8 = 25 > 24）
    const over8 = comparePng(32, makePatchPng(64, 64, { x: 0, y: 0, pw: 8, ph: 8, delta: 25 }), base, threshold);
    expect(over8.verdict).toBe('不同');
    expect(over8.diff?.block[8].差).toBe(25);

    // 真画面左上画红块
    const changed = comparePng(30, sourcePng(30, true), sourcePng(30), threshold);
    expect(changed.verdict).toBe('不同');
    expect(changed.note).toContain('16×16');

    // 解码失败与尺寸不同
    expect(comparePng(30, Buffer.from('不是 PNG'), base, threshold)).toMatchObject({ verdict: '不同', note: expect.stringContaining('比不了') });
    expect(comparePng(30, makePatchPng(32, 32), base, threshold)).toMatchObject({ verdict: '不同', note: expect.stringContaining('尺寸不同') });
  });
});

describe('段级四档聚合与复查命令', () => {
  it('按最严重档位定段级；最差帧按档位严重度优先挑出；档 3 默认不放行需显式确认，档 4 永远拒认', () => {
    const base = makePatchPng(64, 64);
    const sameFrame = comparePng(0, base, Buffer.from(base), threshold);
    // 帧 1：微差（整帧偏 2 级，block16 = 2.0）
    const microFrame = comparePng(1, makePatchPng(64, 64, { x: 0, y: 0, pw: 64, ph: 64, delta: 2 }), base, threshold);
    // 帧 2：阈值内·容差内（4×4 差 12 级，block16 = 0.75 < 2.0，验证严重度优先于 block16）
    const withinNormal = comparePng(2, makePatchPng(64, 64, { x: 0, y: 0, pw: 4, ph: 4, delta: 12 }), base, threshold);
    // 帧 3：阈值内·看一眼（16×16 差 8 级，block16 = 8.0）
    const withinGlance = comparePng(3, makePatchPng(64, 64, { x: 0, y: 0, pw: 16, ph: 16, delta: 8 }), base, threshold);
    // 帧 4：超阈值不同（64×64 差 5 级，block16 = 5.0 < 8.0，验证档 4 优先于档 3）
    const rejectedFrame = comparePng(4, makePatchPng(64, 64, { x: 0, y: 0, pw: 64, ph: 64, delta: 5 }), base, threshold);

    // 档 1
    expect(evaluateReuseFrames([sameFrame])).toMatchObject({ tier: '一样', accepted: true, worstFrame: null, diffSummary: null });

    // 档 2
    const evalMicro = evaluateReuseFrames([sameFrame, microFrame]);
    expect(evalMicro).toMatchObject({ tier: '微差', accepted: true, glanceCount: 0 });
    expect(evalMicro.worstFrame?.frame).toBe(1);
    expect(evalMicro.diffSummary).toMatchObject({
      diffFrameCount: 1,
      worstFrame: 1,
      maxDiff: 2,
      overallMaxDiff: 2,
      over0Ratio: 1,
      over8Ratio: 0,
      over32Ratio: 0,
      block16: 2,
      block64: 2,
      block8: 2,
      blockVerdict: '容差内',
    });

    // 档 3（混有微差和两种阈值内）：最差帧是看一眼帧 3，且 overallMaxDiff 保留帧 2 的 12 级
    const evalWithinDefault = evaluateReuseFrames([sameFrame, microFrame, withinNormal, withinGlance]);
    expect(evalWithinDefault).toMatchObject({ tier: '阈值内', accepted: false, glanceCount: 1 });
    expect(evalWithinDefault.worstFrame?.frame).toBe(3);
    expect(evalWithinDefault.diffSummary).toMatchObject({ diffFrameCount: 3, worstFrame: 3, maxDiff: 8, overallMaxDiff: 12, block16: 8, blockVerdict: '看一眼' });

    // 档 3（只有微差和阈值内容差内）：即使微差帧 block16=2 > 阈值内帧 block16=0.75，最差帧仍是导致落入档 3 的帧 2
    const evalWithinPriority = evaluateReuseFrames([microFrame, withinNormal]);
    expect(evalWithinPriority.worstFrame?.frame).toBe(2);

    // 档 3 带显式确认放行
    expect(evaluateReuseFrames([sameFrame, microFrame, withinNormal, withinGlance], { acceptWithinThreshold: true })).toMatchObject({ tier: '阈值内', accepted: true });

    // 档 4 永远拒认（即使带上 acceptWithinThreshold: true），且最差帧指向档 4 帧 4 而非 block16 更高的档 3 帧 3
    const evalRejected = evaluateReuseFrames([sameFrame, withinGlance, rejectedFrame], { acceptWithinThreshold: true });
    expect(evalRejected).toMatchObject({ tier: '不同', accepted: false });
    expect(evalRejected.worstFrame?.frame).toBe(4);

    // 复查命令包含段键、最差帧号和 --vs 短提交
    expect(recheckCommand('6-追来', 48, 'abcdef0123456789')).toContain('anim still 6-追来 48 --vs abcdef012345');
  });
});

describe('找旧版、登记沿用', () => {
  it('找最近一份切片和 wav 都在的（段签缺了当场补）；登记后新指纹有切片和 wav（克隆）、段签记 沿用；旧的删了新的照用；gc 扫到的是新指纹自己的切片', async () => {
    const fixture = await placeOldVersion('甲');
    const second = makeArtifact('乙');
    expect(hasNewFingerprint(segKey, second, work)).toBeNull();
    let passCount = 0;
    const { oldVersion } = await findOldVersion(segKey, second.pictureFingerprint, { frameCount: 48, waitGate: async () => void passCount++, work: work });
    expect(oldVersion!.fingerprint).toBe(fixture.pictureFingerprint.fingerprint);
    expect(oldVersion!.master).toBe(fixture.画面);
    expect(oldVersion!.sound).toBe(fixture.sound);
    expect(passCount).toBe(1);
    expect(await matchesSlice(oldVersion!.segStamp, fixture.画面, fixture.sound)).toBe(true);
    expect((await findOldVersion(segKey, second.pictureFingerprint, { frameCount: 47, waitGate: letThrough, work: work })).unused.join()).toContain('48 帧');

    const r = registerReuse(segKey, oldVersion!, second, { reason: '搬函数', frame: [0, 47], commit: 'abc', renderCommit: { commit: '源头提交', dirty: false }, level: '视频' }, work);
    expect(r.master).toBe(second.画面);
    expect(r.sound).toBe(second.sound);
    expect(hasNewFingerprint(segKey, second, work)).toBe('切片在');
    const segStamp = readSegStamp(segKey, second.pictureFingerprint.fingerprint, work)!;
    expect(segStampComplete(segStamp)).toBe(true);
    expect(segStamp).toMatchObject({ version: 3, soundFingerprint: second.soundFingerprint.fingerprint });
    expect(segStamp.reuse).toMatchObject({ reusedFrom: fixture.pictureFingerprint.fingerprint, origRender: fixture.pictureFingerprint.fingerprint, reason: '搬函数', frame: [0, 47], commit: 'abc' });
    expect(segStamp.signature).toEqual(oldVersion!.segStamp.signature);
    expect(await matchesSlice(segStamp, r.master, r.sound)).toBe(true);
    expect(fingerprintHistory(segKey, path.dirname(r.master)).map((h) => h.fingerprint)).toEqual(expect.arrayContaining([second.pictureFingerprint.fingerprint, second.soundFingerprint.fingerprint]));
    // .指纹.json 记的是像素源头的提交，不是认下时的提交：下次认指纹在它上面重出旧帧
    expect(fingerprintHistory(segKey, path.dirname(r.master)).find((h) => h.fingerprint === second.pictureFingerprint.fingerprint)!.renderCommit).toEqual({ commit: '源头提交', dirty: false });
    // 没有临时文件留下
    expect(fs.readdirSync(path.dirname(r.master)).filter((n) => n.includes('写入中'))).toEqual([]);

    // cache gc 的扫描：新指纹的切片是它自己的一份
    const foundMedia = scanKey('母版', segKey, work).media.find((m) => m.fingerprint === second.pictureFingerprint.fingerprint.slice(0, 16));
    expect(foundMedia).toMatchObject({ storeKind: '切片' });

    // 连着认：原渲 指到真渲的那份
    const artifactC = makeArtifact('丙');
    const { oldVersion: oldVersionForThird } = await findOldVersion(segKey, artifactC.pictureFingerprint, { frameCount: 48, waitGate: letThrough, work: work });
    expect(oldVersionForThird!.fingerprint).toBe(second.pictureFingerprint.fingerprint);
    const r2 = registerReuse(segKey, oldVersionForThird!, artifactC, { reason: '再搬', frame: [0], commit: 'def', renderCommit: { commit: '源头提交', dirty: false }, level: '视频' }, work);
    expect(readSegStamp(segKey, artifactC.pictureFingerprint.fingerprint, work)!.reuse).toMatchObject({ reusedFrom: second.pictureFingerprint.fingerprint, origRender: fixture.pictureFingerprint.fingerprint });

    // 旧指纹的切片、wav、段签删掉（gc 回收旧指纹）：沿用的照样对得上
    fs.rmSync(fixture.画面);
    fs.rmSync(fixture.sound);
    fs.rmSync(path.join(dataRoot, '段签', work, segKey, fixture.pictureFingerprint.fingerprint.slice(0, 16)), { recursive: true });
    expect(await matchesSlice(readSegStamp(segKey, artifactC.pictureFingerprint.fingerprint, work)!, r2.master, r2.sound)).toBe(true);
    expect(fs.statSync(r2.master).size).toBe(segStamp.master.size);
  });

  it('新指纹渲过（有段签、没 沿用）不算过期；认到一半（段签有 沿用、切片没改名过来）可以重认；切片不在的旧版跳过', async () => {
    const groupD = await placeOldVersion('丁');
    await findOldVersion(segKey, segmentFingerprint('丁之后'), { frameCount: 48, waitGate: letThrough, work: work });
    const segStamp = readSegStamp(segKey, groupD.pictureFingerprint.fingerprint, work)!;
    fs.rmSync(groupD.画面);
    expect(hasNewFingerprint(segKey, groupD, work)).toContain('渲过');
    const productE = makeArtifact('戊');
    const segStampDir = path.join(dataRoot, '段签', work, segKey, productE.pictureFingerprint.fingerprint.slice(0, 16));
    fs.mkdirSync(segStampDir, { recursive: true });
    fs.writeFileSync(path.join(segStampDir, '签.json'), JSON.stringify({ ...segStamp, fingerprint: productE.pictureFingerprint.fingerprint, reuse: { reusedFrom: groupD.pictureFingerprint.fingerprint } }));
    expect(hasNewFingerprint(segKey, productE, work)).toBeNull();
    // 切片删了的旧版跳过
    const found = await findOldVersion(segKey, segmentFingerprint('己'), { frameCount: 48, waitGate: letThrough, work: work });
    expect(found.oldVersion?.fingerprint).not.toBe(groupD.pictureFingerprint.fingerprint);
    expect(await matchesMaster(segStamp, groupD.画面).catch(() => false)).toBe(false);
  });

  it('段签 reuse 持久化分档与差值统计；旧段签（无 tier/diff）向后兼容读取与续认', async () => {
    const tieredKey = '核对-认指纹分档';
    const makeTieredArtifact = (artifactName: string) => {
      const pictureFingerprint: SegFingerprint = {
        segment: tieredKey,
        fingerprint: fingerprintOf(artifactName),
        algorithm: 'merkle-v1',
        items: makeFingerprintItems({ code: { pictureRoot: artifactName, segmentRoot: 'b', settingsRoot: 'c', shellRoot: 'd' } }),
        detail: { modules: {}, asset: {} },
      };
      const soundFp = pairedSoundFingerprint(pictureFingerprint)!;
      return { pictureFingerprint, soundFingerprint: pictureFingerprint, 画面: segPicturePath(tieredKey, pictureFingerprint.fingerprint, work), sound: segSoundPath(tieredKey, soundFp, work) };
    };
    const baseVer = makeTieredArtifact('分档底');
    fs.mkdirSync(path.dirname(baseVer.画面), { recursive: true });
    await runBundledFfmpeg(['-v', 'error', '-y', '-r', '24', '-f', 'image2pipe', '-vcodec', 'png', '-i', '-', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', baseVer.画面], sourcePng(null));
    runCapture([config('ffmpeg'), '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:a', 'pcm_s16le', '-ac', '2', baseVer.sound]);
    writeFingerprint(baseVer.pictureFingerprint, path.dirname(baseVer.画面));

    const microTarget = makeTieredArtifact('分档微差');
    const { oldVersion: ov1 } = await findOldVersion(tieredKey, microTarget.pictureFingerprint, { frameCount: 48, waitGate: letThrough, work });
    expect(ov1!.fingerprint).toBe(baseVer.pictureFingerprint.fingerprint);
    const diffSummary = {
      diffFrameCount: 2,
      worstFrame: 24,
      maxDiff: 2,
      overallMaxDiff: 2,
      over0Ratio: 0.015,
      over8Ratio: 0,
      over32Ratio: 0,
      block16: 0.5,
      block64: 0.1,
      block8: 1.0,
      blockVerdict: '容差内' as const,
    };
    registerReuse(tieredKey, ov1!, microTarget, { reason: '浮点舍入', frame: [0, 24, 47], commit: 'c1', renderCommit: { commit: 'src1', dirty: false }, level: '视频', tier: '微差', diff: diffSummary }, work);
    const microStamp = readSegStamp(tieredKey, microTarget.pictureFingerprint.fingerprint, work)!;
    expect(microStamp.reuse).toMatchObject({ tier: '微差', diff: diffSummary });
    expect(microStamp.reuse?.acceptedWithinThreshold).toBeUndefined();
    const historyLine = JSON.parse(fs.readFileSync(segStampFile(microStamp, historyFileName), 'utf8').trim().split('\n').at(-1)!);
    expect(historyLine).toMatchObject({ reuse: true, tier: '微差', diff: diffSummary });

    // 档 3 显式确认写入 acceptedWithinThreshold: true
    const withinTarget = makeTieredArtifact('分档阈值内');
    const { oldVersion: ov2 } = await findOldVersion(tieredKey, withinTarget.pictureFingerprint, { frameCount: 48, waitGate: letThrough, work });
    const withinDiff = { ...diffSummary, maxDiff: 8, overallMaxDiff: 8, block16: 7.5, blockVerdict: '看一眼' as const };
    registerReuse(tieredKey, ov2!, withinTarget, { reason: '确认可接受', frame: [0, 24, 47], commit: 'c2', renderCommit: { commit: 'src1', dirty: false }, level: '视频', tier: '阈值内', acceptedWithinThreshold: true, diff: withinDiff }, work);
    const withinStamp = readSegStamp(tieredKey, withinTarget.pictureFingerprint.fingerprint, work)!;
    expect(withinStamp.reuse).toMatchObject({ tier: '阈值内', acceptedWithinThreshold: true, diff: withinDiff, origRender: baseVer.pictureFingerprint.fingerprint });

    // 旧段签 JSON（无 tier / acceptedWithinThreshold / diff 字段）照常读取、校验通过且可继续沿用
    const legacyTarget = makeTieredArtifact('旧版段签');
    const { oldVersion: ov3 } = await findOldVersion(tieredKey, legacyTarget.pictureFingerprint, { frameCount: 48, waitGate: letThrough, work });
    registerReuse(tieredKey, ov3!, legacyTarget, { reason: '旧方式认', frame: [0, 47], commit: 'oldc', renderCommit: { commit: 'src1', dirty: false }, level: '视频' }, work);
    const legacyStamp = readSegStamp(tieredKey, legacyTarget.pictureFingerprint.fingerprint, work)!;
    expect(segStampComplete(legacyStamp)).toBe(true);
    expect(legacyStamp.reuse?.tier).toBeUndefined();
    expect(legacyStamp.reuse?.diff).toBeUndefined();
    expect(legacyStamp.reuse?.acceptedWithinThreshold).toBeUndefined();
    expect(await matchesSlice(legacyStamp, legacyTarget.画面, legacyTarget.sound)).toBe(true);
  });

  it('克隆：目标在就拒，不覆盖', () => {
    const a = path.join(sampleDir, '克隆甲');
    const b = path.join(sampleDir, '克隆乙');
    fs.writeFileSync(a, 'x');
    expect(['克隆', '硬链接', '复制']).toContain(cloneFile(a, b));
    expect(fs.readFileSync(b, 'utf8')).toBe('x');
    expect(() => cloneFile(a, b)).toThrow('不覆盖');
  });
});
