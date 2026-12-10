// anim still 短周期常驻热渲染守护（pipeline/渲/静帧守护.ts）：
// 按 (codeRoot, work, level, scale, resourcePackKey) 复用同一个 webpack 产物（serveUrl）、已打开的 Chrome（含热 GPU 着色器缓存）
// 与本机区段网格二进制缓存服务端（SectionMeshCacheServer）。
// - 源码未变（AI 换帧看图、换段看图、跑 --trial 调参）：0 秒跳过 webpack 打包与开浏览器；
// - 渲染源码有改动（engine/、库/、作品画面）：自动原地重打包并热切 serveUrl，仍复用热浏览器与区段网格缓存；
// - pipeline/ 或资产锁/地形版本有改动：自动重启守护，杜绝 Node ESM 模块缓存陈旧；
// - 闲置超过 idleMs（默认 5 分钟，可通过 ANIM_STILL_DAEMON_IDLE_SEC 调整）自动关闭浏览器、删临时包、清锁退出，不长期占后台。
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { RenderLevel } from '../../engine/段/设置值.ts';
import { segFrameCount } from '../../engine/段/段定义.ts';
import { codeRoot } from '../环境/路径.ts';
import { dataPath } from '../环境/配置.ts';
import { workName, workRoot } from '../环境/作品.ts';
import { loadAllSegments, matchSelector, type SegInfo } from '../清单/清单.ts';
import { readResourcePackSelection, resourcePackSelectionKey, verifySegResourcePacks, withSegResourcePack } from '../资产/资产锁.ts';
import { checkSelectedSegCues } from '../段框架/自动.ts';
import { passRenderGate } from '../闸/闸.ts';
import { DetailCollector } from '../运行记录/渲染明细.ts';
import { recordPhase, stageSummary, type StageRecord } from '../运行记录/阶段.ts';
import { bundleProject, launchBrowser, type Composition, type RenderSession } from './会话.ts';
import { expectedVersion, prepareBrowser } from './浏览器.ts';
import { withShaderCache } from './着色器缓存.ts';
import { openBrowserWithWatchdog } from './页面崩溃.ts';
import { removeBundles } from './打包残留.ts';
import { collectSolveCache, waitSolveCacheWrites } from './求解缓存收集.ts';
import { collectTerrainUsage, recordMeasuredFrames, waitTerrainUsageWrites } from './地形用量.ts';
import { startSectionMeshCacheServer, type SectionMeshCacheServer } from './区段网格缓存.ts';
import { expectedComposition, renderStills, stillExt, stillFile, stillFrameList, type StillImage, type StillOutput, type StillVariantDone } from './渲.ts';
import { segPictureParams } from './段产物.ts';
import { filmProfile, renderParams, type RenderParamsTable } from './设置.ts';
import { segRenderEnv, segTerrainNow, shellTrialTable, trialEnv, trialEnvName, trialReadsFullTerrain, trialTerrain } from './地形注入.ts';
import { pagePlanEnv } from './加载计划.ts';
import { trialSuffix, type TrialGroup } from './试看组.ts';
import type { HeadlessBrowser } from './渲染器.ts';

/**
 * 热守护闲置自动退出时长（默认 5 分钟）：
 * 按使用习惯调参：AI 连续调参频繁看图可用环境变量 ANIM_STILL_DAEMON_IDLE_SEC=600 延长到 10 分钟；
 * 低内存机器可设 120 秒更快释放常驻浏览器，或 ANIM_STILL_DAEMON=0 / --no-daemon 关闭常驻守护。
 */
export const defaultStillDaemonIdleMs = 5 * 60 * 1000;

export const stillDaemonIdleMs = (): number => {
  const raw = process.env.ANIM_STILL_DAEMON_IDLE_SEC;
  if (raw !== undefined) {
    const sec = Number(raw);
    if (Number.isFinite(sec) && sec >= 10) return sec * 1000;
  }
  return defaultStillDaemonIdleMs;
};

export const daemonLockDir = () => dataPath('run', 'locks');

export type DaemonKeyInput = { codeDir: string; work: string; level: RenderLevel; scale: number | undefined; packKey: string };
export const daemonKeyOf = (o: DaemonKeyInput): string =>
  crypto.createHash('sha256').update(JSON.stringify([path.resolve(o.codeDir), o.work, o.level, o.scale ?? 'film', o.packKey])).digest('hex').slice(0, 12);

export const daemonInfoPath = (key: string) => path.join(daemonLockDir(), `still-daemon-${key}.json`);

export type DaemonInfo = {
  key: string;
  pid: number;
  port: number;
  token: string;
  codeDir: string;
  work: string;
  level: RenderLevel;
  scale?: number;
  packKey: string;
  pipelineStamp: string;
  startedAt: number;
};

const skipWalkDirs = new Set(['node_modules', '.git', '预览', 'dist', 'build', '.cache']);
const metadataFileNames = new Set(['清单.ts', '段.ts', '时间线.ts', '末态.ts', '地形视图.ts', '声音表.生成.ts', '声音地址.生成.ts', '默认.ts', '台词.toml', '材质包.toml', '本机地形.txt']);
const isWorkMetadataFile = (p: string) => {
  const base = path.basename(p);
  return metadataFileNames.has(base) || base.includes('字幕');
};

const hashTreeMeta = (roots: readonly string[], hash: crypto.Hash, filter?: (filePath: string) => boolean) => {
  const walk = (p: string) => {
    let st: fs.Stats;
    try {
      st = fs.lstatSync(p);
    } catch {
      return;
    }
    if (st.isSymbolicLink()) return;
    if (st.isFile()) {
      if (p.endsWith('.test.ts') || p.endsWith('.test.tsx')) return;
      if (filter && !filter(p)) return;
      hash.update(`${p}\0${st.size}\0${Math.trunc(st.mtimeMs)}\n`);
      return;
    }
    if (!st.isDirectory()) return;
    const entries = fs.readdirSync(p, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      if (e.name.startsWith('.') || skipWalkDirs.has(e.name)) continue;
      walk(path.join(p, e.name));
    }
  };
  for (const r of roots) walk(r);
};

/** 快速扫描源码树 mtime+size 签名（约 15 ms，不读文件内容）：区分管线/段元数据变动（重启守护刷新 ESM）与渲染画面变动（原地热切打包） */
export const computeSourceStamps = (codeDir: string, workDir: string): { pipelineStamp: string; renderStamp: string } => {
  const pipeHash = crypto.createHash('sha256');
  hashTreeMeta([
    path.join(codeDir, 'pipeline'),
    path.join(codeDir, 'assets', '资产锁'),
    path.join(codeDir, 'assets', '地形版本.json'),
    path.join(codeDir, 'engine', 'voxel', '方块表编译.ts'),
    path.join(codeDir, 'engine', 'voxel', '方块发光.ts'),
    path.join(codeDir, 'engine', 'voxel', '面格式.ts'),
    path.join(workDir, '资产锁'),
  ], pipeHash);
  hashTreeMeta([workDir], pipeHash, isWorkMetadataFile);
  const pipelineStamp = pipeHash.digest('hex').slice(0, 16);

  const renderHash = crypto.createHash('sha256').update(pipelineStamp);
  hashTreeMeta([
    path.join(codeDir, 'engine'),
    path.join(codeDir, '库'),
    workDir,
  ], renderHash);
  return { pipelineStamp, renderStamp: renderHash.digest('hex').slice(0, 16) };
};

const readBody = (req: http.IncomingMessage): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

const httpJson = <T>(port: number, method: string, urlPath: string, body?: unknown, timeoutMs = 15_000): Promise<{ status: number; data: T }> =>
  new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body), 'utf8');
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path: urlPath,
        headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.byteLength } : undefined,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          try {
            resolve({ status: res.statusCode ?? 0, data: (text ? JSON.parse(text) : {}) as T });
          } catch (e) {
            reject(new Error(`静帧守护响应解析失败（${res.statusCode}）：${(e as Error).message}`));
          }
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error(`静帧守护请求超时（${timeoutMs} ms）`));
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });

const isPidAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const readDaemonInfo = (infoFile: string): DaemonInfo | null => {
  try {
    const info = JSON.parse(fs.readFileSync(infoFile, 'utf8')) as DaemonInfo;
    if (!info || typeof info.pid !== 'number' || typeof info.port !== 'number' || typeof info.token !== 'string') return null;
    if (!isPidAlive(info.pid)) {
      fs.rmSync(infoFile, { force: true });
      return null;
    }
    return info;
  } catch {
    return null;
  }
};

type PreparedVariant = {
  suffix: string;
  channelSuffix: string;
  env: Record<string, string>;
  /** 整页连出（或单帧）预计算好的加载计划环境变量 */
  plansByFrameKey: Record<string, Record<string, string>>;
};

type DaemonRenderRequest = {
  token: string;
  renderStamp: string;
  segKey: string;
  level: RenderLevel;
  composition: Composition;
  subtitledParams: RenderParamsTable;
  frames: number[];
  outDir: string;
  frameByFrame: boolean;
  filmScale: boolean;
  image: StillImage;
  variants: PreparedVariant[];
  purpose: string;
};

type DaemonFastStillRequest = {
  token: string;
  renderStamp: string;
  selector: string;
  frameArgs: string[];
  level: RenderLevel;
  outDir: string;
  frameByFrame: boolean;
  filmScale: boolean;
  image: StillImage;
  trialGroups?: TrialGroup[];
  shellTrialRaw?: string;
  cuesFailed: [string, string][];
  purpose: string;
};

type DaemonRenderResponse = {
  ok: boolean;
  fallback?: boolean;
  error?: string;
  files?: string[];
  segKey?: string;
  segSize?: { width: number; height: number };
  frames?: number[];
  variantSeconds?: number[];
  summary?: string;
  reusedBundle?: boolean;
  bundleSec?: number;
};

/** 守护进程主体：由 `anim still --daemon-serve` 在分离后台子进程中启动 */
export const runStillDaemonServer = async (o: { key: string; level: RenderLevel; scale?: number; segKey: string; idleMs?: number }) => {
  try {
    os.setPriority(10);
  } catch {
    // 忽略优先级设置失败
  }
  const codeDir = codeRoot();
  const wDir = workRoot();
  const wName = workName();
  const idleMs = o.idleMs ?? stillDaemonIdleMs();
  const packSelection = readResourcePackSelection(wDir, undefined, undefined, o.segKey);
  const packKey = resourcePackSelectionKey(packSelection);
  const infoFile = daemonInfoPath(o.key);
  const token = crypto.randomBytes(16).toString('hex');
  const params = o.scale === undefined ? renderParams(o.level) : { ...renderParams(o.level), scale: o.scale };
  const filmScale = o.scale === undefined;

  let stamps = computeSourceStamps(codeDir, wDir);
  let serveUrl = await withSegResourcePack(wDir, o.segKey, () => bundleProject(undefined, `静帧守护:${wName}:${o.level}`));
  let browser: HeadlessBrowser | undefined;
  let meshServer: SectionMeshCacheServer | undefined;
  let watchdog: Awaited<ReturnType<typeof openBrowserWithWatchdog>>['watchdog'] | undefined;
  let shuttingDown = false;
  let activeRequests = 0;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let queue: Promise<void> = Promise.resolve();
  let server: http.Server | undefined;

  const cleanupAndExit = async (code = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (idleTimer) clearTimeout(idleTimer);
    try {
      fs.rmSync(infoFile, { force: true });
    } catch {
      // 忽略
    }
    try {
      await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
    } catch {
      // 忽略
    }
    try {
      await waitSolveCacheWrites();
      await waitTerrainUsageWrites();
      await browser?.close({ silent: true });
      await meshServer?.close();
    } catch {
      // 忽略
    } finally {
      removeBundles(serveUrl);
    }
    process.exit(code);
  };

  const resetIdleTimer = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (activeRequests === 0) void cleanupAndExit(0);
      else resetIdleTimer();
    }, idleMs);
    idleTimer.unref();
  };

  try {
    const exePath = await prepareBrowser();
    const shaderStore = dataPath('cache', '着色器', `${expectedVersion()}-${params.gl}`);
    const opened = await openBrowserWithWatchdog(
      () => withShaderCache(shaderStore, () => launchBrowser({ gl: params.gl, scale: params.scale, logLevel: 'error', executable: exePath })),
      exePath,
      (b) => b.close({ silent: true }),
    );
    browser = opened.browser;
    watchdog = opened.watchdog;
    collectSolveCache(browser);
    if (filmScale) collectTerrainUsage(browser);
    if (process.env.ANIM_MESH_CACHE !== '0' && process.env.ANIM_MESH_CACHE_MAX_GB !== '0') {
      meshServer = await startSectionMeshCacheServer(wDir);
      meshServer.attachBrowser(browser);
    }

    let cachedAllSegments: Promise<SegInfo[]> | null = null;
    const getAllSegments = () => (cachedAllSegments ??= loadAllSegments());
    const pictureParamsCache = new Map<string, RenderParamsTable>();
    const pagePlanCache = new Map<string, Record<string, string>>();
    let planCacheStamp = stamps.renderStamp;

    const handleRender = async (req: DaemonRenderRequest): Promise<DaemonRenderResponse> => {
      if (!browser || !watchdog) throw new Error('热守护浏览器未就绪');
      let reusedBundle = true;
      let bundleSec = 0;
      if (req.renderStamp !== stamps.renderStamp) {
        const t0 = Date.now();
        const nextUrl = await withSegResourcePack(wDir, req.segKey, () => bundleProject(undefined, `静帧守护重打:${wName}:${o.level}`));
        const prevUrl = serveUrl;
        serveUrl = nextUrl;
        stamps = { ...stamps, renderStamp: req.renderStamp };
        planCacheStamp = req.renderStamp;
        pagePlanCache.clear();
        reusedBundle = false;
        bundleSec = (Date.now() - t0) / 1000;
        removeBundles(prevUrl);
      }
      const ext = stillExt(req.image);
      const variantSeconds: number[] = [];
      const records: StageRecord[] = [];
      const label = `still:${wName}/${req.segKey}:${req.level}`;
      const queueStartMs = Date.now();
      let summary = '';
      await passRenderGate(
        async () => {
          const t0 = Date.now();
          const gateWait = recordPhase(records, label, '等闸', queueStartMs, (t0 - queueStartMs) / 1000);
          const detail = new DetailCollector(label);
          const sessionView: Pick<RenderSession, 'serveUrl' | 'browser' | 'params'> = {
            serveUrl,
            browser: browser!,
            params: req.subtitledParams,
          };
          await detail.pack(async () => {
            for (const [i, v] of req.variants.entries()) {
              if (i) await waitSolveCacheWrites();
              const vt0 = Date.now();
              const mergedEnv = { ...(meshServer?.env ?? {}), ...v.env };
              await watchdog!.pack(() =>
                renderStills(sessionView, req.composition, req.segKey, req.frames, req.outDir, {
                  frameByFrame: req.frameByFrame,
                  env: mergedEnv,
                  planOf: async (pageFrames) => v.plansByFrameKey[pageFrames.join(',')] ?? {},
                  suffix: v.suffix,
                  image: req.image,
                  completed: (emitted) => detail.frameDone(i * req.frames.length + emitted),
                }),
              );
              variantSeconds.push((Date.now() - vt0) / 1000);
            }
          });
          if (req.filmScale) await recordMeasuredFrames(req.segKey, req.frames);
          const outputTime = recordPhase(records, label, '出帧', t0, (Date.now() - t0) / 1000);
          await detail.writeOut(records);
          summary = `${stageSummary([gateWait, outputTime])}（${req.frames.length} 帧${req.variants.length > 1 ? ` × ${req.variants.length} 组` : ''}）`;
        },
        undefined,
        {},
        { kind: 'still', work: wName, segment: req.segKey, level: req.level, frameCount: req.frames.length * req.variants.length, frame: req.frames.join(',').slice(0, 60), purpose: req.purpose },
      );
      await waitSolveCacheWrites();
      await meshServer?.flush();
      const files = req.variants.flatMap((v) => req.frames.map((f) => stillFile(req.outDir, req.segKey, f, v.suffix, ext)));
      return { ok: true, files, variantSeconds, summary, reusedBundle, bundleSec };
    };

    /** 快路径：复用守护进程内已缓存的全片 49 段元数据与加载计划，让客户端跳过 2.5 秒 loadAllSegments() */
    const handleFastStill = async (req: DaemonFastStillRequest): Promise<DaemonRenderResponse> => {
      const prevTrialEnv = process.env[trialEnvName];
      if (req.shellTrialRaw === undefined) delete process.env[trialEnvName];
      else process.env[trialEnvName] = req.shellTrialRaw;
      try {
        const allSegments = await getAllSegments();
        const matched = matchSelector(allSegments, req.selector);
        if (matched.length !== 1) return { ok: false, fallback: true };
        const seg = matched[0]!;
        // 段有独立材质包覆盖且与当前守护不一致时回退常规路径
        const segPackKey = resourcePackSelectionKey(readResourcePackSelection(wDir, undefined, undefined, seg.key));
        if (segPackKey !== packKey) return { ok: false, fallback: true };
        checkSelectedSegCues({ written: [], failed: new Map(req.cuesFailed) }, [seg]);
        verifySegResourcePacks(wDir, seg.key);
        const frames = stillFrameList(req.frameArgs, seg.key, segFrameCount(seg.segment, filmProfile().fps));
        const toEmit = [...new Set(frames)];
        const composition = expectedComposition(seg, allSegments, params.inputProps);
        for (const f of toEmit) {
          if (!(f >= 0 && f < composition.durationInFrames)) throw new Error(`${seg.key} 只有 ${composition.durationInFrames} 帧，没有第 ${f} 帧`);
        }
        const ppKey = `${seg.key}:${req.level}`;
        let subtitledParams = pictureParamsCache.get(ppKey);
        if (!subtitledParams) {
          subtitledParams = { ...segPictureParams(allSegments, [seg], req.level)[0]!, scale: params.scale };
          pictureParamsCache.set(ppKey, subtitledParams);
        }
        if (req.renderStamp !== planCacheStamp) {
          pagePlanCache.clear();
          planCacheStamp = req.renderStamp;
        }
        const getPlanEnv = async (env: Record<string, string>, pageFrames: readonly number[]) => {
          const pk = `${seg.key}|${JSON.stringify(env)}|${subtitledParams!.scale}|${pageFrames.join(',')}`;
          let cached = pagePlanCache.get(pk);
          if (!cached) {
            cached = await pagePlanEnv(seg, env, subtitledParams!, pageFrames);
            pagePlanCache.set(pk, cached);
          }
          return cached;
        };
        const trialGroups: (TrialGroup | undefined)[] = req.trialGroups ?? [undefined];
        const preparedVariants: PreparedVariant[] = [];
        for (const g of trialGroups) {
          const mode = trialReadsFullTerrain(g ? g.table : shellTrialTable()) ? '完整' : '正式';
          const env = { ...segRenderEnv(seg.key, segTerrainNow(seg, g ? g.terrain : trialTerrain(), g?.table), mode), ...(g ? g.env : trialEnv()) };
          const plansByFrameKey: Record<string, Record<string, string>> = {};
          if (toEmit.length > 1 && !req.frameByFrame) {
            plansByFrameKey[toEmit.join(',')] = await getPlanEnv(env, toEmit);
          } else {
            for (const f of toEmit) plansByFrameKey[String(f)] = await getPlanEnv(env, [f]);
          }
          preparedVariants.push({ suffix: g ? trialSuffix(g) : '', channelSuffix: '', env, plansByFrameKey });
        }
        const rendered = await handleRender({
          token: req.token,
          renderStamp: req.renderStamp,
          segKey: seg.key,
          level: req.level,
          composition,
          subtitledParams,
          frames: toEmit,
          outDir: req.outDir,
          frameByFrame: req.frameByFrame,
          filmScale: req.filmScale,
          image: req.image,
          variants: preparedVariants,
          purpose: req.purpose,
        });
        return { ...rendered, segKey: seg.key, segSize: { width: seg.segment.width, height: seg.segment.height }, frames: toEmit };
      } finally {
        if (prevTrialEnv === undefined) delete process.env[trialEnvName];
        else process.env[trialEnvName] = prevTrialEnv;
      }
    };

    server = http.createServer((req, res) => {
      const parsed = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (req.method === 'GET' && parsed.pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, pid: process.pid, pipelineStamp: stamps.pipelineStamp, renderStamp: stamps.renderStamp }));
        return;
      }
      if (req.method === 'POST' && parsed.pathname === '/shutdown') {
        void (async () => {
          const body = JSON.parse((await readBody(req)).toString('utf8') || '{}') as { token?: string };
          if (body.token !== token) {
            res.writeHead(403);
            res.end('{}');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"ok":true}');
          setTimeout(() => void cleanupAndExit(0), 20);
        })();
        return;
      }
      if (req.method === 'POST' && (parsed.pathname === '/render' || parsed.pathname === '/still-fast')) {
        const isFast = parsed.pathname === '/still-fast';
        void (async () => {
          let payload: DaemonRenderRequest | DaemonFastStillRequest;
          try {
            payload = JSON.parse((await readBody(req)).toString('utf8')) as DaemonRenderRequest | DaemonFastStillRequest;
          } catch {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: '请求体 JSON 非法' }));
            return;
          }
          if (payload.token !== token) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: '令牌不匹配' }));
            return;
          }
          activeRequests++;
          resetIdleTimer();
          const run = queue.then(() => (isFast ? handleFastStill(payload as DaemonFastStillRequest) : handleRender(payload as DaemonRenderRequest)));
          queue = run.then(
            () => undefined,
            () => undefined,
          );
          try {
            const result = await run;
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(result));
          } catch (e) {
            const msg = (e as Error).message || String(e);
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: msg }));
            // 浏览器已崩或断连时主动退出，下一次自动冷启干净守护
            if (/Target closed|Session closed|Protocol error|Page crashed|浏览器/.test(msg)) {
              setTimeout(() => void cleanupAndExit(1), 50);
            }
          } finally {
            activeRequests--;
            resetIdleTimer();
          }
        })();
        return;
      }
      res.writeHead(404);
      res.end('{}');
    });

    await new Promise<void>((resolve, reject) => {
      server!.once('error', reject);
      server!.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const info: DaemonInfo = {
      key: o.key,
      pid: process.pid,
      port,
      token,
      codeDir,
      work: wName,
      level: o.level,
      ...(o.scale !== undefined ? { scale: o.scale } : {}),
      packKey,
      pipelineStamp: stamps.pipelineStamp,
      startedAt: Date.now(),
    };
    fs.mkdirSync(path.dirname(infoFile), { recursive: true });
    const tmp = `${infoFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(info, null, 2));
    fs.renameSync(tmp, infoFile);

    process.on('SIGTERM', () => void cleanupAndExit(0));
    process.on('SIGINT', () => void cleanupAndExit(0));
    resetIdleTimer();
  } catch {
    await cleanupAndExit(1);
  }
};

/** 停止本检出下所有运行中的 anim still 热守护 */
export const stopStillDaemons = async (targetCodeDir = codeRoot()): Promise<number> => {
  const dir = daemonLockDir();
  if (!fs.existsSync(dir)) return 0;
  const resolved = path.resolve(targetCodeDir);
  let stopped = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isFile() || !e.name.startsWith('still-daemon-') || !e.name.endsWith('.json')) continue;
    const fp = path.join(dir, e.name);
    const info = readDaemonInfo(fp);
    if (!info) continue;
    if (path.resolve(info.codeDir) !== resolved) continue;
    try {
      await httpJson(info.port, 'POST', '/shutdown', { token: info.token }, 3000);
      stopped++;
    } catch {
      try {
        process.kill(info.pid, 'SIGTERM');
        stopped++;
      } catch {
        // 进程已退出
      }
      fs.rmSync(fp, { force: true });
    }
  }
  return stopped;
};

const ensureDaemonRunning = async (o: { key: string; level: RenderLevel; scale?: number; segKey: string; pipelineStamp: string }): Promise<DaemonInfo | null> => {
  const infoFile = daemonInfoPath(o.key);
  const existing = readDaemonInfo(infoFile);
  if (existing) {
    try {
      const health = await httpJson<{ ok?: boolean; pipelineStamp?: string }>(existing.port, 'GET', '/health', undefined, 2000);
      if (health.status === 200 && health.data.ok) {
        if (health.data.pipelineStamp === o.pipelineStamp) return existing;
        // pipeline/ 或资产锁有变动：优雅停掉旧守护，避免 Node ESM 模块缓存陈旧
        await httpJson(existing.port, 'POST', '/shutdown', { token: existing.token }, 3000).catch(() => {});
        const waitEnd = Date.now() + 4000;
        while (Date.now() < waitEnd && isPidAlive(existing.pid)) await new Promise((r) => setTimeout(r, 80));
      }
    } catch {
      fs.rmSync(infoFile, { force: true });
    }
  }

  // 分离拉起独立热守护子进程（不开 shell，兼容 macOS 与 Windows，也不留空转任务记录）
  const entry = path.join(codeRoot(), 'pipeline', '渲', '静帧守护入口.ts');
  const args = [entry, '--key', o.key, '--work', workName(), '--seg', o.segKey, '--level', o.level];
  if (o.scale !== undefined) args.push('--scale', String(o.scale));
  const child = spawn(process.execPath, args, {
    cwd: codeRoot(),
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: process.env,
  });
  child.unref();

  // 等待守护首次打包并就绪（上限 90 秒）
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const info = readDaemonInfo(infoFile);
    if (info && isPidAlive(info.pid)) {
      try {
        const health = await httpJson<{ ok?: boolean }>(info.port, 'GET', '/health', undefined, 2000);
        if (health.status === 200 && health.data.ok) return info;
      } catch {
        // 尚在启动中
      }
    }
    if (child.pid && !isPidAlive(child.pid)) return null;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
};

/**
 * 客户端零加载快路径：在调用 loadAllSegments()（~2.5s）之前，先看本机是否已有匹配的活热守护；
 * 若命中且 pipelineStamp 未变，直接把 selector 与帧号交给热守护（守护内存已缓存全片元数据与加载计划），客户端省掉全部 49 段加载。
 * 返回 null 表示尚未起守护或需回退常规路径（首次起守护、pipeline 变动或段有独立材质包覆盖）。
 */
export const tryFastDaemonStill = async (o: {
  selector: string;
  frameArgs: string[];
  level: RenderLevel;
  outDir: string;
  frameByFrame: boolean;
  output: StillOutput;
  trial?: TrialGroup[];
  onVariantDone?: (v: StillVariantDone) => void;
  cuesFailed: ReadonlyMap<string, string>;
}): Promise<{ files: string[]; segKey: string; segSize: { width: number; height: number }; frames: number[] } | null> => {
  const wDir = workRoot();
  const defaultPackKey = resourcePackSelectionKey(readResourcePackSelection(wDir));
  const key = daemonKeyOf({ codeDir: codeRoot(), work: workName(), level: o.level, scale: o.output.scale, packKey: defaultPackKey });
  const info = readDaemonInfo(daemonInfoPath(key));
  if (!info) return null;
  const stamps = computeSourceStamps(codeRoot(), wDir);
  if (info.pipelineStamp !== stamps.pipelineStamp) return null;
  try {
    const health = await httpJson<{ ok?: boolean; pipelineStamp?: string }>(info.port, 'GET', '/health', undefined, 1500);
    if (health.status !== 200 || !health.data.ok || health.data.pipelineStamp !== stamps.pipelineStamp) return null;
  } catch {
    return null;
  }
  const reqBody: DaemonFastStillRequest = {
    token: info.token,
    renderStamp: stamps.renderStamp,
    selector: o.selector,
    frameArgs: o.frameArgs,
    level: o.level,
    outDir: o.outDir,
    frameByFrame: o.frameByFrame,
    filmScale: o.output.scale === undefined,
    image: o.output.image,
    trialGroups: o.trial,
    shellTrialRaw: process.env[trialEnvName],
    cuesFailed: [...o.cuesFailed.entries()],
    purpose: process.env.ANIM_PURPOSE ?? '核对',
  };
  let res: { status: number; data: DaemonRenderResponse };
  try {
    res = await httpJson<DaemonRenderResponse>(info.port, 'POST', '/still-fast', reqBody, 30 * 60 * 1000);
  } catch {
    return null;
  }
  if (res.data.fallback) return null;
  if (res.status !== 200 || !res.data.ok || !res.data.files || !res.data.segKey || !res.data.frames || !res.data.segSize) {
    throw new Error(res.data.error || `热守护快路径出图失败（HTTP ${res.status}）`);
  }
  const bundleNote = res.data.reusedBundle ? '复用热包、热浏览器与元数据' : `热守护增量重打包 ${(res.data.bundleSec ?? 0).toFixed(1)} 秒`;
  console.log(`== 热守护（${bundleNote}）：${res.data.summary ?? ''}`);
  if (o.onVariantDone) {
    const ext = stillExt(o.output.image);
    const trialGroups: (TrialGroup | undefined)[] = o.trial ?? [undefined];
    trialGroups.forEach((g, idx) => {
      const suffix = g ? trialSuffix(g) : '';
      o.onVariantDone!({
        suffix,
        trial: g,
        channelSuffix: '',
        files: res.data.frames!.map((f) => stillFile(o.outDir, res.data.segKey!, f, suffix, ext)),
        seconds: res.data.variantSeconds?.[idx] ?? 0,
      });
    });
  }
  return { files: res.data.files, segKey: res.data.segKey, segSize: res.data.segSize, frames: res.data.frames };
};

/**
 * 通过常驻热守护执行常规 anim still：
 * - 返回 string[] 表示热守护已完成出图；返回 null 表示守护未起通（调用方无感回退到常规一次性会话）。
 */
export const renderStillViaDaemon = async (
  s: SegInfo,
  frames: number[],
  level: RenderLevel,
  outDir: string,
  o: { frameByFrame?: boolean; trial?: TrialGroup[]; onVariantDone?: (v: StillVariantDone) => void; output?: StillOutput },
): Promise<string[] | null> => {
  const output: StillOutput = o.output ?? { image: { format: 'png' } };
  const ext = stillExt(output.image);
  const filmScale = output.scale === undefined;
  const toEmit = [...new Set(frames)];
  const wDir = workRoot();
  const packSelection = readResourcePackSelection(wDir, undefined, undefined, s.key);
  const packKey = resourcePackSelectionKey(packSelection);
  const key = daemonKeyOf({ codeDir: codeRoot(), work: workName(), level, scale: output.scale, packKey });
  const stamps = computeSourceStamps(codeRoot(), wDir);

  const info = await ensureDaemonRunning({ key, level, scale: output.scale, segKey: s.key, pipelineStamp: stamps.pipelineStamp });
  if (!info) return null;

  // 所有段元数据、字幕与页面加载计划在新鲜的客户端进程中算好，彻底杜绝守护侧 Node ESM 缓存过期
  const allSegments = await loadAllSegments();
  verifySegResourcePacks(wDir, s.key);
  const baseParams = output.scale === undefined ? renderParams(level) : { ...renderParams(level), scale: output.scale };
  const composition = expectedComposition(s, allSegments, baseParams.inputProps);
  for (const f of toEmit) {
    if (!(f >= 0 && f < composition.durationInFrames)) throw new Error(`${s.key} 只有 ${composition.durationInFrames} 帧，没有第 ${f} 帧`);
  }
  const subtitledParams: RenderParamsTable = { ...segPictureParams(allSegments, [s], level)[0]!, scale: baseParams.scale };

  const trialGroups: (TrialGroup | undefined)[] = o.trial ?? [undefined];
  const preparedVariants: PreparedVariant[] = [];
  for (const g of trialGroups) {
    const mode = trialReadsFullTerrain(g ? g.table : shellTrialTable()) ? '完整' : '正式';
    const env = { ...segRenderEnv(s.key, segTerrainNow(s, g ? g.terrain : trialTerrain(), g?.table), mode), ...(g ? g.env : trialEnv()) };
    const plansByFrameKey: Record<string, Record<string, string>> = {};
    if (toEmit.length > 1 && !o.frameByFrame) {
      plansByFrameKey[toEmit.join(',')] = await pagePlanEnv(s, env, subtitledParams, toEmit);
    } else {
      for (const f of toEmit) plansByFrameKey[String(f)] = await pagePlanEnv(s, env, subtitledParams, [f]);
    }
    preparedVariants.push({ suffix: g ? trialSuffix(g) : '', channelSuffix: '', env, plansByFrameKey });
  }

  const reqBody: DaemonRenderRequest = {
    token: info.token,
    renderStamp: stamps.renderStamp,
    segKey: s.key,
    level,
    composition,
    subtitledParams,
    frames: toEmit,
    outDir,
    frameByFrame: !!o.frameByFrame,
    filmScale,
    image: output.image,
    variants: preparedVariants,
    purpose: process.env.ANIM_PURPOSE ?? '核对',
  };

  let res: { status: number; data: DaemonRenderResponse };
  try {
    res = await httpJson<DaemonRenderResponse>(info.port, 'POST', '/render', reqBody, 30 * 60 * 1000);
  } catch {
    return null;
  }
  if (res.status !== 200 || !res.data.ok || !res.data.files) {
    throw new Error(res.data.error || `热守护出图失败（HTTP ${res.status}）`);
  }
  const bundleNote = res.data.reusedBundle ? '复用热包与浏览器' : `热守护增量重打包 ${(res.data.bundleSec ?? 0).toFixed(1)} 秒`;
  console.log(`== 热守护（${bundleNote}）：${res.data.summary ?? ''}`);
  if (o.onVariantDone) {
    trialGroups.forEach((g, idx) => {
      const v = preparedVariants[idx]!;
      o.onVariantDone!({
        suffix: v.suffix,
        trial: g,
        channelSuffix: v.channelSuffix,
        files: toEmit.map((f) => stillFile(outDir, s.key, f, v.suffix, ext)),
        seconds: res.data.variantSeconds?.[idx] ?? 0,
      });
    });
  }
  return res.data.files;
};
