// 统一封装段级 `renderMedia` 参数拼装与离线混音并发调度：
// `pipeline/出片/渲段.ts`、`pipeline/出片/试看.ts`、`pipeline/渲/测速.ts` 共用，避免三路各自复制 20 余项编码参数与离线混音编排而漂移。
import type { RenderBackend } from './后端.ts';
import type { SegInfo } from '../清单/清单.ts';
import { encoderArgsOverride, frameTimeoutMs, type RenderParamsTable } from './设置.ts';
import { prepareOfflineMix, type AudioDecodeCache } from './离线混音.ts';
import { withPageAllowance, type PageAllowance } from './页池.ts';

export type RenderMediaParams = Parameters<RenderBackend['renderMedia']>[0];

export type SegmentMediaInput<R> = {
  segment: SegInfo;
  workDir: string;
  serveUrl: string;
  composition: RenderMediaParams['composition'];
  browser: RenderMediaParams['puppeteerInstance'];
  params: RenderParamsTable & { audioCodec?: RenderMediaParams['audioCodec'] };
  /** 同段几页交错出帧（页数.ts 定）；不给照渲染参数，1 页 */
  pages?: PageAllowance;
  envVariables: Record<string, string>;
  outputLocation: string;
  /** 写入声音 WAV 的路径；纯声明段由 Node 并发混音，非声明段交给 Remotion separateAudioTo */
  audioLocation?: string;
  /** 用于离线混音的帧范围（闭区间） */
  audioFrameRange: readonly [number, number];
  /** 传给 Remotion 的 frameRange（undefined 时省略字段，与整段渲染保持一致） */
  renderFrameRange?: RenderMediaParams['frameRange'];
  /** 是否在非离线混音路径上向 Remotion 传 separateAudioTo / audioCodec（测速不需要落盘 WAV） */
  separateAudioFallback?: boolean;
  /** 是否启用快速/硬件编码（试看片传 true；预览级由 params.inputProps.level 自动判定；正式视频级切片永不开启） */
  fastEncode?: boolean;
  audioCache: AudioDecodeCache;
  extraOptions?: Partial<RenderMediaParams>;
  runRender: (options: RenderMediaParams) => Promise<R>;
};

/** 并发运行 Remotion 画面渲染与纯声明段 Node 离线混音，统一参数拼装与异常清理 */
export const renderSegmentMedia = async <R>(input: SegmentMediaInput<R>): Promise<{ result: R; usedOfflineAudio: boolean }> => {
  const { params } = input;
  const offlineAudio = prepareOfflineMix(input.segment, {
    workDir: input.workDir,
    fps: input.composition.fps,
    frameRange: input.audioFrameRange,
    inputProps: params.inputProps as Record<string, unknown>,
    cache: input.audioCache,
  });
  const fallbackSeparate = !offlineAudio && input.separateAudioFallback && input.audioLocation;
  const mediaOptions: RenderMediaParams = {
    ...(fallbackSeparate ? { separateAudioTo: input.audioLocation, audioCodec: params.audioCodec } : {}),
    serveUrl: input.serveUrl,
    composition: input.composition,
    ...(input.renderFrameRange !== undefined ? { frameRange: input.renderFrameRange } : {}),
    outputLocation: input.outputLocation,
    inputProps: params.inputProps,
    envVariables: input.envVariables,
    puppeteerInstance: input.browser,
    chromiumOptions: { gl: params.gl },
    codec: params.codec,
    crf: params.crf,
    x264Preset: params.x264Preset,
    encodingMaxRate: params.encodingMaxRate,
    encodingBufferSize: params.encodingBufferSize,
    colorSpace: params.colorSpace,
    pixelFormat: params.pixelFormat,
    muted: offlineAudio ? true : params.muted,
    imageFormat: params.imageFormat,
    jpegQuality: params.jpegQuality,
    scale: params.scale,
    concurrency: input.pages?.limit ?? params.concurrency,
    ffmpegOverride: encoderArgsOverride(params, { fastEncode: input.fastEncode }),
    timeoutInMilliseconds: frameTimeoutMs,
    overwrite: true,
    ...input.extraOptions,
  };
  // 任一侧失败后，仍需等另一侧释放浏览器、关文件，才能让外层清理临时产物。
  const [video, audio] = await Promise.allSettled([
    Promise.resolve().then(() => (input.pages ? withPageAllowance(input.pages, () => input.runRender(mediaOptions)) : input.runRender(mediaOptions))),
    offlineAudio && input.audioLocation ? offlineAudio.renderTo(input.audioLocation) : null,
  ]);
  if (video.status === 'rejected') throw video.reason;
  if (audio.status === 'rejected') throw audio.reason;
  return { result: video.value, usedOfflineAudio: !!offlineAudio };
};
