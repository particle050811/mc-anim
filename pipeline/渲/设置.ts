// 渲染参数（全部显式传给 Remotion，并整份进指纹）。每段渲出来就是成片的一截（用户 11-05 定「母版 = 成片切片」）：
// 叠层、字幕画在段里，Remotion 直接按成片参数压（x264 medium CRF 18 + 码率上限、BT.709），成片只接不重压；段的声音和画面同一遍出（段产物.ts 打开 muted、separateAudioTo 出 wav）。
// 视频级 PNG 帧、截图按成片档放大；预览级 JPEG、不放大、inputProps level=预览。
// 并发 1 只管静帧、校验这些一页出的；整段渲染同段开几页按空闲内存自动定（用户 2026-12-24，页数.ts），页数不改画面，不进这张表、不进指纹。
import { config } from '../环境/配置.ts';
import { normalizeSettings, type SegSubtitle, type RenderLevel } from '../../engine/段/设置值.ts';

/**
 * 成片档：默认 4K60（用户 11-05 定「默认 4K60」，1080P60 只是可选项，ANIM_FILM_PROFILE=1080p60）。帧率是输出帧率（段.ts 写秒，engine/段/出帧.ts 换成输出帧）。
 * 码率上限是 x264 的 VBV（缓冲快满时提 QP，不是硬截）：4K 40 Mbps（用户 11-05 定「用 40mbps 稍微高点」，B 站 4K 档约 16 Mbps）；
 * 1080P60 按 11-05 实测每帧 250 kbit 够 B 站二压不掉画质，取 15 Mbps（用户没单独点这个数）。缓冲都是上限的 2 倍。
 * 渲染倍数是截图放大倍数，进指纹；母版就是成片的分辨率，合成不再缩放（用户 11-04「还是用原生的 1080P 而不是重新压缩 不要给未来留技术债务」，11-05 再定「母版分辨率肯定要改成和发布版一致的」）。
 * 1080p 1.5 倍（11-05 以前是 2 倍出 2560×1440，那些母版、认可参考都是 1440 的），4k 3 倍；换档母版全部重渲。
 */
export const filmTierTable = {
  '4k60': { renderMultiplier: 3, width: 3840, height: 2160, fps: 60, maxBitrate: '40M', bufferSize: '80M' },
  '1080p60': { renderMultiplier: 1.5, width: 1920, height: 1080, fps: 60, maxBitrate: '15M', bufferSize: '30M' },
} as const;
export type FilmTierName = keyof typeof filmTierTable;
export const filmProfile = () => {
  const name = config('成片档');
  if (!(name in filmTierTable)) throw new Error(`成片档 ${name} 不认识，只能是 ${Object.keys(filmTierTable).join('、')}（ANIM_FILM_PROFILE）`);
  return { name: name as FilmTierName, ...filmTierTable[name as FilmTierName] };
};
/** 母版、叠层的宽高（视频级 = 页面 1280×720 × 渲染倍数；预览级不放大） */
export const masterSize = (level: RenderLevel): [number, number] => {
  const renderScale = level === '预览' ? 1 : filmProfile().renderMultiplier;
  return [1280 * renderScale, 720 * renderScale];
};

/**
 * Agent 自己看的静帧（anim still 主题以「工作-」开头、视频级）：和成片同一级别、同一套渲染参数，只是出 1080P、有损 JPEG
 * （用户 12-06「渲染的时候就只渲染 1080P，然后再进行一些有损压缩，再给 AI 看」：Claude 看图长边超过约 1568 像素先缩小，4K PNG 多不出信息）。
 * 倍数照 1080p60 成片档（页面 1280×720 × 1.5）；细分门槛按输出像素算（engine/core/渲染级别.ts），远处地形比 4K 成片粗一级，就是 1080P 成片的样子。
 * 质量 85 是 Agent 定的：量过同几帧的体积和清楚程度（见 .agents/memory/代码/望远.md「Agent 自己看的图」）。
 */
export const agentStillScale = () => Math.min(filmTierTable['1080p60'].renderMultiplier, filmProfile().renderMultiplier);
export const agentJpegQuality = 85;
/** 设成 1 等于每条 anim still 都加 --full；still --vs 拿它让对方检出出原样（旧代码的检出不认 --full，环境变量它不看、本来就出原样） */
export const fullStillEnv = 'ANIM_STILL_FULL';

export const frameTimeoutMs = 10 * 60 * 1000; // 体素世界第一帧要建几十秒的区段，默认 30 秒不够；不影响画面，不进指纹

const glBackend = () => config('gl') as 'angle' | 'swangle' | 'egl' | 'swiftshader' | 'vulkan' | 'angle-egl';

/**
 * x264 的线程数（ANIM_X264_THREADS）。空（默认）不传，x264 按核数自己定（10 核开 15 条帧线程）：快，但同一份画面压两遍码流不一样、
 * 解出来的像素也不一样。原因是码率上限（VBV）加帧线程：规划一帧的大小要读前面还没压完的帧「目前估计多大」
 * （x264 encoder/ratecontrol.c 的 update_vbv_plan），读到多少看那几条线程跑到哪。1 = 单线程，逐字节确定，慢。
 * 数字和别的办法见 .agents/memory/优化/渲染性能.md「同一份画面压两遍，切片不一样」。设了才进渲染参数（也就进指纹）：线程数不同码流不同。
 */
const x264Threads = (): number | undefined => {
  const text = config('x264_threads');
  if (!text) return undefined;
  const n = Number(text);
  if (!Number.isInteger(n) || n < 1) throw new Error(`编码线程 ${text} 不认识，只能是正整数或留空（ANIM_X264_THREADS）`);
  return n;
};

/** 段的画面：字幕是这一段的（段字幕.ts），进 inputProps 也就进指纹 */
export const renderParams = (level: RenderLevel, subtitles: readonly SegSubtitle[] = []) => {
  const filmTier = filmProfile();
  const threads = x264Threads();
  return {
    inputProps: normalizeSettings({ level: level, outputFps: filmTier.fps, subtitles: subtitles }),
    codec: 'h264' as const,
    crf: 18,
    x264Preset: 'medium' as const,
    encodingMaxRate: filmTier.maxBitrate,
    encodingBufferSize: filmTier.bufferSize,
    colorSpace: 'bt709' as const,
    pixelFormat: 'yuv420p' as const,
    muted: true,
    imageFormat: level === '预览' ? ('jpeg' as const) : ('png' as const),
    jpegQuality: 95,
    scale: level === '预览' ? 1 : filmTier.renderMultiplier,
    gl: glBackend(),
    concurrency: 1,
    ...(threads === undefined ? {} : { x264Threads: threads }),
  };
};

export type RenderParamsTable = ReturnType<typeof renderParams>;

/**
 * 预览级与试看片快速编码开关（默认开启；正式视频级 anim film 切片永远不走此分支，仍严格用 libx264 medium CRF 18）：
 * - macOS（darwin）：使用苹果硬件编码器 `h264_videotoolbox`（`-profile:v high -q:v 65 -allow_sw 1`），显著降低 CPU 占用并加快预览/试看压制；
 *   若需强制 CPU x264（例如排查色域/码流差异），可设环境变量 `ANIM_HW_ENCODE=0`。
 * - 非 macOS 或 `ANIM_HW_ENCODE=0`：把 libx264 的 `-preset medium` 放宽为 `-preset veryfast`（保持 CRF 18 与 BT.709）。
 * - 显式指定 `ANIM_X264_THREADS` 时一律走 libx264 + `-threads`，确保确定性码流语义不被覆盖。
 */
export type EncoderOverrideOptions = {
  /** 试看片（pipeline/出片/试看.ts）传 true；预览级由 params.inputProps.level === '预览' 自动启用 */
  fastEncode?: boolean;
  /** 单测注入平台，生产默认 process.platform */
  platform?: NodeJS.Platform;
};

const x264OnlyValueFlags = new Set(['-preset', '-crf', '-bufsize', '-maxrate']);

/**
 * 渲染参数里 Remotion 没有对应选项的编码参数，经 renderMedia 的 ffmpegOverride 接到它起的 ffmpeg 上。出切片、试看片、测速都传这个。
 * 只动压 x264 的那条命令（边出帧边压的 pre-stitcher）；并行编码时最后封装那条是 -c:v copy，原样返回。
 */
export const encoderArgsOverride = (
  p: { x264Threads?: number; inputProps?: { level?: RenderLevel } },
  opts: EncoderOverrideOptions = {},
) => ({ args }: { args: string[] }): string[] => {
  const at = args.findIndex((arg, k) => arg === 'libx264' && args[k - 1] === '-c:v');
  if (at < 0) return args;
  if (p.x264Threads !== undefined) {
    return [...args.slice(0, at + 1), '-threads', String(p.x264Threads), ...args.slice(at + 1)];
  }
  const useFast = Boolean(opts.fastEncode || p.inputProps?.level === '预览');
  if (!useFast) return args;
  const platform = opts.platform ?? process.platform;
  if (platform === 'darwin' && process.env.ANIM_HW_ENCODE !== '0') {
    const out: string[] = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!;
      if (i === at) {
        out.push('h264_videotoolbox', '-profile:v', 'high', '-q:v', '65', '-allow_sw', '1');
        continue;
      }
      if (x264OnlyValueFlags.has(a) && i + 1 < args.length) {
        i++;
        continue;
      }
      out.push(a);
    }
    return out;
  }
  // 非 macOS 或显式 ANIM_HW_ENCODE=0：保留 libx264，将 preset 切为 veryfast 提速
  const out = [...args];
  const presetAt = out.indexOf('-preset');
  if (presetAt >= 0 && presetAt + 1 < out.length) out[presetAt + 1] = 'veryfast';
  else out.splice(at + 1, 0, '-preset', 'veryfast');
  return out;
};
