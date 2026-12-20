// 新段的工厂：场时间线 + 窗口段。纯模块（段.ts、场的 时间线.ts 用）。
// 段 = 场时间线上 [起, 止) 这一截（.agents/memory/代码/架构.md「新章节一律用场窗口」）。段.ts 里不写段键、段长、画幅：段键只在目录名（和清单里），
// 段长由窗口推，画幅取时间线的（不给就是 defaultSegFormat）。声音 cue 用 声音助手.ts 的 放、说 写一次，画面那头 <SegSound> 照表放（段画面.tsx）。
// 跨段的音效、配乐写在场时间线的 声音 里（场声音.ts），每个窗口段自动带上落在自己窗口里的那一截。
// 场时间线的 gainAutomation 是跨段的音量走势（配乐淡入淡出、出手前把音效收一下这类），乘到本时间线各窗口段的资产 cue 上（场声音的那截、段自己 放() 的都乘；音量包络.ts）。
// 时间一律是秒（决策 0015）。窗口的起止对齐到 1/段格 秒，段首尾相接、段长落在格上；事件、cue 的秒不对齐。
import { defineSeg, segFps, validateSoundCues, type AssetCue, type SegmentDef, type SoundCue, type OverlayDef } from './段定义.ts';
import { definitelyDisjoint, sceneSoundSlice, type SceneSoundOptions, type ResolvedSceneSound } from './场声音.ts';
import { isCollectingSounds, makeSoundHelper, type SoundHelper, type SoundTable } from './声音助手.ts';
import { resolveEvents, resolveMoment, type EventDef, type Moment, type ResolvedEvent } from './时间线.ts';
import { applyEnvelopes, checkEnvelope, type GainEnvelope, type GainPoint } from './音量包络.ts';

/** 页面 1280×720（成片渲染 scale 2 出 2K，见 段定义.ts 文件头） */
export const defaultSegFormat = { width: 1280, height: 720 } as const;

/** 时刻里直接写 帧 的按 段格（60 帧一秒）算 */
const axisAt = <Ext>(resolveTime?: (t: Ext) => number) => ({ fps: segFps, ...(resolveTime ? { resolveTime } : {}) });
/** 秒对齐到段格 */
const snapSec = (sec: number) => Math.round(sec * segFps) / segFps;

export type SceneTimeline<K extends string = string, Ext = never> = {
  scene: string;
  width: number;
  height: number;
  /** 事件在场时间线上的秒 */
  events: Readonly<Record<K, ResolvedEvent>>;
  /** 原始定义（接、扩展时刻在段里再解时要用） */
  eventDefs: Readonly<Record<K, EventDef<Ext>>>;
  resolveTime?: (t: Ext) => number;
  /** 场时间线总长（秒），给了就查窗口不超出 */
  duration?: number;
  /** 跨段的场声音（起止已解成场时间线的秒）：本时间线上的每个窗口段自动放落在自己窗口里的那一截 */
  sound?: readonly ResolvedSceneSound[];
  /** 跨段的音量走势（点已解成场时间线的秒） */
  gainAutomation?: readonly ResolvedGainAutomation[];
};

/** 音量走势管哪些声音：按名（场声音的名、段里 放() 的名），或按资产分 配乐（id 以 配乐/ 开头）、非配乐。台词不归它管 */
export type GainTarget = { names: readonly string[] } | { kind: '配乐' | '非配乐' };
/** 一条跨段的音量走势：管哪些、几个点（时刻是事件名或时刻，dB，到这一点的过渡）。几条都管到同一个声音的，倍数相乘 */
export type GainAutomationDef<K extends string, Ext> = { target: GainTarget; points: readonly (Omit<GainPoint, 'sec'> & { 在: Endpoint<K, Ext> })[] };
export type ResolvedGainAutomation = { target: GainTarget; envelope: GainEnvelope };

const targets = (t: GainTarget, c: AssetCue) => ('names' in t ? t.names.includes(c.name) : (t.kind === '配乐') === c.asset.startsWith('配乐/'));

/** 场时间线上的一个跨段声音：在 = 文件头（或入点秒那一处）落在哪一刻；止 不给就放到文件完，循环的要给 */
export type SceneSoundDef<K extends string, Ext> = SceneSoundOptions & { 在: Endpoint<K, Ext>; end?: Endpoint<K, Ext> | { 长秒: number } };

const isDurSec = (x: unknown): x is { 长秒: number } => typeof x === 'object' && x !== null && '长秒' in x;
const lazySoundTimelines = new WeakSet<object>();

/** 一条场时间线：场键、事件表；画幅不给就用 defaultSegFormat。扩展时刻（如 歌网格.ts 的拍、句）给 resolveTime。
 *  sound 可传数组（立即求值并校验）或工厂函数 () => [...]（惰性求值：注册段画幅/帧数或渲染其他段时不触发重型逐刻音效计算，首次读 sound 或 anim cues 收集时算一次并缓存）。
 */
export const defineSceneTimeline = <const K extends string, Ext = never>(d: {
  scene: string;
  events: Readonly<Record<K, EventDef<Ext>>>;
  aspect?: { width: number; height: number };
  resolveTime?: (t: Ext) => number;
  duration?: number;
  sound?: readonly SceneSoundDef<NoInfer<K>, Ext>[] | (() => readonly SceneSoundDef<NoInfer<K>, Ext>[]);
  gainAutomation?: readonly GainAutomationDef<NoInfer<K>, Ext>[];
}): SceneTimeline<K, Ext> => {
  const axis = axisAt(d.resolveTime);
  const events = resolveEvents(d.events, axis);
  const secAt = (e: Endpoint<K, Ext>): number => (typeof e === 'string' ? eventSecAt({ scene: d.scene, events: events }, e as K) : resolveMoment(e, d.events, axis));
  const resolveSounds = (raw: readonly SceneSoundDef<NoInfer<K>, Ext>[]): ResolvedSceneSound[] => {
    const names = new Set<string>();
    return raw.map((x): ResolvedSceneSound => {
      const { 在: at, end: end, ...options } = x;
      const soundName = x.name ?? x.asset.slice(x.asset.lastIndexOf('/') + 1);
      if (names.has(soundName)) throw new Error(`场 ${d.scene} 的场声音重名「${soundName}」：给 名 区分`);
      names.add(soundName);
      const startSec = secAt(at);
      const endSec = end === undefined ? undefined : isDurSec(end) ? startSec + end.长秒 : secAt(end);
      if (startSec < 0) throw new Error(`场声音「${soundName}」起在第 ${startSec} 秒，场时间线从 0 起`);
      if (endSec !== undefined && !(endSec > startSec)) throw new Error(`场声音「${soundName}」[${startSec}, ${endSec}) 是空的或反了`);
      if (x.循环 && endSec === undefined) throw new Error(`场声音「${soundName}」循环，要给 end`);
      if (x.fadeOutSec !== undefined && !(x.fadeOutSec > 0)) throw new Error(`场声音「${soundName}」：淡出秒要是正数`);
      return { ...options, name: soundName, startSec, ...(endSec !== undefined ? { endSec } : {}) };
    });
  };
  const automation = (d.gainAutomation ?? []).map((x, i): ResolvedGainAutomation => {
    const envelope = x.points.map(({ 在: at, ...p }) => ({ ...p, sec: secAt(at) }));
    checkEnvelope(envelope, `场 ${d.scene} 的第 ${i + 1} 条音量走势`);
    return { target: x.target, envelope };
  });
  const base: SceneTimeline<K, Ext> = {
    scene: d.scene,
    width: d.aspect?.width ?? defaultSegFormat.width,
    height: d.aspect?.height ?? defaultSegFormat.height,
    events: events,
    eventDefs: d.events,
    resolveTime: d.resolveTime,
    duration: d.duration,
    ...(automation.length ? { gainAutomation: automation } : {}),
  };
  if (typeof d.sound === 'function') {
    const factory = d.sound;
    lazySoundTimelines.add(base);
    Object.defineProperty(base, 'sound', {
      enumerable: true,
      configurable: true,
      get() {
        const resolved = resolveSounds(factory());
        Object.defineProperty(base, 'sound', { value: resolved, writable: true, enumerable: true, configurable: true });
        return resolved;
      },
    });
  } else {
    base.sound = resolveSounds(d.sound ?? []);
  }
  return base;
};

/** 窗口的端点：事件名，或直接给时刻（接 也能接事件名） */
export type Endpoint<K extends string, Ext> = K | Moment<Ext>;

/** 给 声音 回调的：放、说、接着说，和各事件的段内秒、段长 */
export type SegSoundParams<K extends string> = SoundHelper & { events: Readonly<Record<K, number>>; sec: number };

export type WindowSegDef<K extends string = string> = SegmentDef & {
  sceneWindow: { startSec: number; endSec: number };
  /** 各事件在本段里的段内秒（不在本段的也照算，会是负数或不小于段长） */
  eventSec: Readonly<Record<K, number>>;
  /** 标记段框架做的段：画面用 段画面.tsx 的 definePicture，anim cues 给它生成声音表、地址表 */
  framework: '窗口段';
};

/**
 * 场时间线上 [起, 止) 这一截（起止对齐到 1/段格 秒）。止 也可以写 { 长秒 }。
 * 声音：回调里用 放、说 写 cue（时长、峰值取 声音表；声音表 是本段目录里 anim cues 生成的 声音表.生成.ts 的默认导出）。
 */
export const windowSeg = <K extends string, Ext = never>(
  timeline: SceneTimeline<K, Ext>,
  d: {
    start: Endpoint<K, Ext>;
    end: Endpoint<K, Ext> | { 长秒: number };
    soundTable?: SoundTable;
    sound?: (p: SegSoundParams<K>) => readonly SoundCue[];
    terrain?: readonly string[];
    continuous?: boolean;
    overlay?: readonly OverlayDef[];
    /** 报错里认段用的名字（可选；不写报错里就说「本段」） */
    name?: string;
    /** 不放场时间线上的跨段声音：true = 全不放，或列出不放的名（插进来的另一个地方的镜头之类） */
    excludeSceneSound?: true | readonly string[];
  },
): WindowSegDef<K> => {
  const axis = axisAt(timeline.resolveTime);
  const secAt = (e: Endpoint<K, Ext>): number => (typeof e === 'string' ? eventSecAt(timeline, e as K) : resolveMoment(e, timeline.eventDefs, axis));
  const startSec = snapSec(secAt(d.start));
  const endSec = snapSec(isDurSec(d.end) ? startSec + d.end.长秒 : secAt(d.end as Endpoint<K, Ext>));
  const displayName = d.name ?? '本段';
  if (!(endSec > startSec)) throw new Error(`${displayName}的窗口 [${startSec}, ${endSec}) 秒是空的或反了`);
  if (startSec < 0) throw new Error(`${displayName}的窗口起在第 ${startSec} 秒，场时间线从 0 起`);
  if (timeline.duration !== undefined && endSec > timeline.duration + 1e-9) throw new Error(`${displayName}的窗口止在第 ${endSec} 秒，超出场时间线（${timeline.duration} 秒）`);
  const durSec = endSec - startSec;
  const eventSec = Object.fromEntries(Object.entries<ResolvedEvent>(timeline.events).map(([k, v]) => [k, v.sec - startSec])) as Record<K, number>;
  const span = { startSec, endSec };
  const excludeNames = d.excludeSceneSound;
  const automation = timeline.gainAutomation ?? [];
  const automate = (c: SoundCue): SoundCue => {
    if (c.lines !== undefined) return c;
    const envs = automation.filter((x) => targets(x.target, c)).map((x) => x.envelope);
    return envs.length ? applyEnvelopes(c, envs, startSec) : c;
  };
  const computeSounds = (): readonly SoundCue[] | undefined => {
    const helper = makeSoundHelper({ sec: durSec, 表: d.soundTable, segmentName: d.name });
    const ownSounds = d.sound?.({ ...helper, events: eventSec, sec: durSec });
    const sceneSlice =
      excludeNames === true
        ? []
        : (timeline.sound ?? [])
            .filter((x) => !excludeNames?.includes(x.name) && !definitelyDisjoint(x, span))
            .flatMap((x) => {
              const audioFile = helper.数(x.asset);
              // 收集模式下表里还没有：先不出 cue，量完再执行一遍
              return audioFile ? sceneSoundSlice(x, span, audioFile) : [];
            });
    return ownSounds || sceneSlice.length ? [...(ownSounds ?? []), ...sceneSlice].map(automate) : undefined;
  };
  const deferSound = lazySoundTimelines.has(timeline) && !isCollectingSounds();
  const eagerSounds = deferSound ? undefined : computeSounds();
  const seg = defineSeg({
    scene: timeline.scene,
    sec: durSec,
    width: timeline.width,
    height: timeline.height,
    terrain: d.terrain ?? [],
    sceneWindow: span,
    ...(d.continuous ? { continuous: true } : {}),
    ...(eagerSounds ? { sound: eagerSounds } : {}),
    ...(d.overlay ? { overlay: d.overlay } : {}),
  });
  const out: WindowSegDef<K> = { ...seg, sceneWindow: span, eventSec, framework: '窗口段' };
  if (deferSound) {
    Object.defineProperty(out, 'sound', {
      enumerable: true,
      configurable: true,
      get() {
        const sounds = computeSounds();
        validateSoundCues(sounds, durSec);
        Object.defineProperty(out, 'sound', { value: sounds, writable: true, enumerable: true, configurable: true });
        return sounds;
      },
    });
  }
  return out;
};

const eventSecAt = <K extends string>(timeline: { scene: string; events: Readonly<Record<K, ResolvedEvent>> }, eventName: K) => {
  const e = timeline.events[eventName];
  if (!e) throw new Error(`场 ${timeline.scene} 的时间线里没有事件「${eventName}」`);
  return e.sec;
};

/** 是不是段框架做的段（pipeline 按这个决定要不要给它生成声音表、地址表）：窗口段这类工厂做的（写 框架 字段），或 defineSeg 手写了声音 cue 的 */
export const isFrameworkSeg = (seg: SegmentDef): boolean => typeof (seg as { framework?: unknown }).framework === 'string' || Boolean(seg.sound?.length);
