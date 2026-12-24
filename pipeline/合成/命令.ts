// anim film <选择器…> [--name <名>] [--level 视频|预览] [--rerender] [--share] [--draft|--delivery] [--load-limit <倍数>] [--pages <数>|auto] [--frames a-b]：唯一的出片路（anim render 用户 11-06 定删掉，决策/0014），
//   选择器同 选段（段键、段名、编号、场键、章、章范围），一段也行；缺的段当场渲，再接成片。
//   --draft 直接出到 run/草稿/（--name 以「工作-」开头也默认进草稿，除非加 --delivery），不写进 交付/、绝不重复存两份（用户 11-30 定）。
// anim film timeline <交付夹|成片 mp4>：给已有成片按当前代码补 <片名>.时间轴.json（出片/时间轴文件.ts），发布夹的 mp4 也行。
// anim film --cut <剪辑表> [--no-cut-cache]：照作品 发布/<名>.toml 的剪辑表截、接、插黑场、定格（出片/剪成片.ts，决策/0019，用户 12-05 定古城单独发布）；各截的小片按内容键缓存（缓存/剪辑截.ts）。
// 动手渲之前先跑一遍快检（检查/开渲前.ts）：出到交付的有违规就不渲，--no-preflight 跳过；草稿、试看只提醒。
//   设了 REMOTION_ANIM_TRIAL 是试看出片（出片/试看.ts，用户 11-17 定）：照切片的编码当场渲、出到 run/草稿/，正式产物一样不碰；--frames 只在这时、只配一段。
import type { Command } from '../cli/命令.ts';
import { UsageError, parseArgs } from '../cli/参数.ts';
import { loadAllSegments, selectSegs } from '../清单/清单.ts';
import { renderLevels, type RenderLevel } from '../../engine/段/设置值.ts';
import { assembleFilm, resolveFilmTarget, type FilmOutputTarget } from '../出片/拼成片.ts';
import { assembleCutFilm, cutFilmName, resolveCutFile } from '../出片/剪成片.ts';
import { backfillTimeline } from '../出片/时间轴文件.ts';
import { checkSelectedSegCues, runCuesBeforeRender } from '../段框架/自动.ts';
import { codeRoot } from '../环境/路径.ts';
import { workName, workRoot } from '../环境/作品.ts';
import { preflight, preflightRules } from '../检查/开渲前.ts';
import { measureStage, stageSummary } from '../运行记录/阶段.ts';
import type { RunRecord } from '../运行记录/记录.ts';
import { trialActive } from '../渲/地形注入.ts';
import { parsePages } from '../渲/页数.ts';
import { flashSummary } from '../验收/闪光命令.ts';
import { scanFilm } from '../验收/整屏亮度.ts';
import path from 'node:path';

/** 超过 5 分钟的片子不顺手扫（扫 1 分钟的 4K 约 10 秒） */
const flashScanMaxFrames = 5 * 60 * 60;
/** 出片这次渲过画面，就顺手报一句整屏闪光：白闪黑闪多了伤眼（用户 12-22），看片时才发现得整片重渲。只接切片、只换声音的不扫，画面上次看过了 */
const reportFlash = async ({ film, manifest }: { film: string; manifest: { fps: number; totalFrameCount: number } }, runRecord: RunRecord, stageFrom: number) => {
  if (!runRecord.stage.slice(stageFrom).some((x) => x.stage === '出帧')) return;
  if (manifest.totalFrameCount > flashScanMaxFrames) return;
  try {
    console.log(`${flashSummary(await scanFilm(film, manifest.fps))}。逐处看 anim verify flash，逐镜和切口看 anim preview shots`);
  } catch (e) {
    runRecord.log('警告', `整屏闪光没量成：${(e as Error).message.split('\n')[0]}（成片照常；anim verify flash <成片> 可以补）`);
  }
};

export const composeCommands: Record<string, Command> = {
  film: {
    usage: 'film <选择器…> [--name <名>] [--level 视频|预览] [--rerender] [--share] [--draft|--delivery] [--load-limit <倍数>] [--pages <数>|auto] [--no-preflight] [--frames <起>-<止>（只在试看）]；film --cut <剪辑表> [同上的 --name、--level、--rerender、--share、--draft|--delivery、--load-limit、--pages、--no-preflight] [--no-cut-cache]；film timeline <交付夹|成片 mp4>',
    note: '出片的唯一入口。动手渲之前先跑一遍快检（清单、加载、台词、规矩，零点几秒）：出到交付的有违规就不渲、退出 1，--no-preflight 跳过；草稿、试看只提醒。只改了声音的段沿用旧画面、只重混声音，不重渲。这次渲过画面、5 分钟以内的片子，末尾报一句整屏闪光（同 verify flash）。选择器：段键、段名、编号、场键、章、章范围（6-7），一段也行。按清单顺序取各段（缺的当场渲成切片：画面 mp4 已带叠层、字幕、按成片参数压好，声音另出 wav，渲完派生段签、主检出删同段旧切片；--rerender 全部重渲），画面直接接、声音接起来拉响度，默认出到 交付/<UTC>-<名>/（带 SRT、字幕表、未拉响度的 FLAC、manifest.json）；加 --draft（或 --name 以「工作-」开头）直接出到 <数据根>/run/草稿/<UTC>-工作-<名>/（复用切片缓存，不写 交付/、不复制两份，用户 11-30 定；和别的草稿一样 5 小时没动就删，用户 12-06 定；--delivery 强制出到 交付/）；--load-limit <倍数> 设段间拿渲染锁的 1 分钟负载上限（核数×倍数，0 关闭；--low-priority 默认 2，与整机过载告警线一致）；--pages 定同段开几个页面交错出帧：默认 auto，按真正空闲的内存定、不够就 1 页，渲到一半内存变紧或机身过热当场少开一页；写 1～8 就固定几页、不看内存（用户 12-24 定；一直要写死就配 ANIM_RENDER_PAGES）；页数不改画面；--share 另压一份 1080p60 AV1 约 2.75 Mbps（照 B 站给观众的档，<名>-分享版1080p60.mp4），只在要分享版时加（用户 11-03）。试看：shell 里设了 REMOTION_ANIM_TRIAL（engine/core/试看.ts）就把它原样转给页面、「地形」列的包并进地形版本表，各段照切片的编码当场渲（不读也不写切片缓存，不派生段签、不碰认可、不删旧切片），接成的片出到 <数据根>/run/草稿/<UTC>-工作-试看-<名>/，不进 交付/，能直接和成片对比（用户 11-17 定）；--frames 起-止 只出这段的一截（段内输出帧号、闭区间），只在试看、只选一段时能用。正式出片顺手在交付夹写 <名>.时间轴.json（段、镜头、场时间线事件、每一截声音的成片秒，给 image-flow 播放器画时间轴，格式见 .agents/memory/代码/时间轴.md）。film timeline <交付夹|成片 mp4>：给已有成片按当前代码补时间轴，写在 mp4 旁边；发布/<作品>/<夹>/ 里的 mp4 按字节在 交付/<作品>/ 找出处；manifest.json 记的代码和当前 HEAD 不同就标 stale: true 并提示。film --cut <剪辑表>（发布版剪辑，用户 12-05 定，决策/0019）：照作品目录 发布/<名>.toml（--cut 给表名，或给 .toml 路径）的 "片段" = [ { "段" = "7-传送脱身", "起" = 1.65, "止" = 2.40 }, { "黑场" = 0.034 }, { "段" = "6-古城无声", "到" = "7-撤" }, { "段" = "7-回城报告", "止" = 2.2333, "定格" = 0.6 } ] 出片（中文键要加引号，TOML 1.0 的裸键只认 ASCII）：秒是段内秒、按 60 帧对到最近一帧，起含止不含；到 = 一串整段（起管头一段、止管末一段）；定格 = 停在这截最后一帧几秒（静音）；截点声音默认淡 5 毫秒防爆音，声淡入、声淡出 给秒数改；注 只进逐截表。用到的段缺切片照常渲，画面按各截从切片截出重压（同切片编码参数）再接，声音按样本截接淡后照常拉响度；各截压好的小片按内容键（源切片的内容哈希、截的起止和种类、画淡、编码参数、尺寸、帧率、级别、ffmpeg 和 x264 版本）缓存在 <数据根>/cache/剪辑截/<作品>/，截和源切片都没变的下次直接用、不重压，终端和运行记录里一行报命中几截、省了多少秒，--no-cut-cache 不读也不写（核对缓存路用）；交付夹拼接表换成 逐截表.tsv，manifest 记剪辑表原文，SRT、字幕表、时间轴按新时间轴重算；片名默认是表名',
    跑: async (args, runRecord) => {
      if (args[0] === 'timeline') {
        if (args.length !== 2) throw new UsageError('film timeline <交付夹|成片 mp4>');
        const r = await backfillTimeline(args[1]!);
        for (const n of r.notes) console.log(`== ${n}`);
        const groups = new Set(r.doc.audio.map((x) => x.group).filter(Boolean));
        console.log(`时间轴 ${r.file}：${r.doc.segments.length} 段、${r.doc.shots.length} 镜、${r.doc.markers.length} 个事件、${r.doc.audio.length} 截声音（跨段 ${groups.size} 组，段尾截断 ${r.doc.audio.filter((x) => x.cutAtSegEnd).length} 截）${r.doc.stale ? '，stale' : ''}`);
        return;
      }
      const p = parseArgs(args, { value: ['--name', '--level', '--frames', '--load-limit', '--pages', '--cut'], toggles: ['--rerender', '--share', '--draft', '--delivery', '--no-cut-cache', '--no-preflight'] });
      const cutArg = p.value['--cut'];
      if (cutArg === undefined && p.toggles.has('--no-cut-cache')) throw new UsageError('--no-cut-cache 只配 --cut：整段出片只拷流，不重压');
      if (cutArg !== undefined && p.位置.length) throw new UsageError(`--cut 照剪辑表出片，不再给选择器：${p.位置.join(' ')}`);
      if (cutArg === undefined && !p.位置.length) throw new UsageError('要给选择器（段键、段名、编号、场键、章、6-7 这样的章范围），或 --cut <剪辑表>');
      if (p.toggles.has('--draft') && p.toggles.has('--delivery')) throw new UsageError('--draft 和 --delivery 不能一起用');
      const loadLimitRaw = p.value['--load-limit'];
      const loadLimit = loadLimitRaw === undefined ? undefined : Number(loadLimitRaw);
      if (loadLimit !== undefined && (!Number.isFinite(loadLimit) || loadLimit < 0)) throw new UsageError(`--load-limit 要给非负数（核数倍数，如 2；0 表示不限负载）：${loadLimitRaw}`);
      const pagesRaw = p.value['--pages'];
      if (pagesRaw !== undefined && !/^(auto|[1-8])$/.test(pagesRaw)) throw new UsageError(`--pages 要给 1～8 或 auto：${pagesRaw}`);
      const pages = pagesRaw === undefined ? undefined : parsePages(pagesRaw);
      const level = (p.value['--level'] ?? '视频') as RenderLevel;
      if (!renderLevels.includes(level)) throw new UsageError(`--level 只能是 ${renderLevels.join('、')}`);
      const trial = trialActive();
      if (cutArg !== undefined && (trial || p.value['--frames'] !== undefined)) throw new UsageError('--cut 不配试看（REMOTION_ANIM_TRIAL）和 --frames：剪辑表照正式切片截');
      if (trial && p.toggles.has('--delivery')) throw new UsageError('试看出片不进交付，不能加 --delivery');
      const frameRange = p.value['--frames'];
      // 正式切片是整段、成片要接整段，--frames 只给试看
      if (frameRange !== undefined && !trial) throw new UsageError('--frames 只在试看出片时能用（shell 里设了 REMOTION_ANIM_TRIAL）：正式出片按整段出切片、接整段');
      const frameMatch = frameRange === undefined ? null : /^(\d+)-(\d+)$/.exec(frameRange);
      if (frameRange !== undefined && (!frameMatch || Number(frameMatch[1]) > Number(frameMatch[2]))) throw new UsageError(`--frames 写成 <起>-<止>（段内帧号、闭区间）：${frameRange}`);
      const frames = frameMatch ? ([Number(frameMatch[1]), Number(frameMatch[2])] as [number, number]) : undefined;
      if (trial && p.toggles.has('--rerender')) throw new UsageError('试看出片每次都当场渲、不读切片缓存，不用 --rerender');
      const cutFile = cutArg === undefined ? null : resolveCutFile(cutArg);
      const filmName = p.value['--name'] ?? (cutFile ? cutFilmName(cutFile) + (level === '预览' ? '-预览' : '') : p.位置.join('+') + (frames ? `-${frames[0]}-${frames[1]}` : '') + (level === '预览' ? '-预览' : ''));
      if (/[<>:"/\\|?*\x00-\x1f]/.test(filmName)) throw new UsageError(`--name「${filmName}」不能当文件夹名`);
      const target: FilmOutputTarget | undefined = p.toggles.has('--draft') ? 'draft' : p.toggles.has('--delivery') ? 'delivery' : undefined;
      // 段框架的段：生成的声音表、地址表先和 cue 对齐（要在 选段 之前：表过期时 段.ts 加载就抛错）
      const prep = `命令:film:${workName()}`, start = runRecord.stage.length;
      const cues = await measureStage(runRecord.stage, prep, '声音表', runCuesBeforeRender);
      /** 快检没过、又是出到交付的返回 false */
      const canRender = async (otherSegs: readonly string[] = []) => {
        const failures = p.toggles.has('--no-preflight') ? [] : await measureStage(runRecord.stage, prep, '快检', () => preflight({ otherSegs }));
        if (!failures.length) return true;
        console.error(`开渲前快检：${failures.length} 处违规（anim check ${preflightRules.join(' ')}）`);
        for (const x of failures) console.error(`    ${x}`);
        const draft = trial || resolveFilmTarget(filmName, target) === 'draft';
        console.error(draft ? '草稿照出，正式出片前要改好' : '没有开渲：改这些要动代码，代码一动画面就过期。先改好再渲，一定要带着渲就加 --no-preflight');
        return draft;
      };
      if (cutFile) {
        if (!(await canRender())) return 1;
        console.log(`命令准备 ${stageSummary(runRecord.stage.slice(start))}`);
        const stageFrom = runRecord.stage.length;
        const cut = await assembleCutFilm(cutFile, { level, name: filmName, rerender: p.toggles.has('--rerender'), shareVersion: p.toggles.has('--share'), target, loadLimit, pages, pieceCache: !p.toggles.has('--no-cut-cache'), runRecord, checkSegments: (used) => checkSelectedSegCues(cues, used) });
        await reportFlash(cut, runRecord, stageFrom);
        return;
      }
      const segments = await measureStage(runRecord.stage, prep, '选段', () => selectSegs(p.位置));
      checkSelectedSegCues(cues, segments);
      const picked = new Set(segments.map((s) => s.key));
      if (!(await canRender((await loadAllSegments()).filter((s) => !picked.has(s.key)).map((s) => path.relative(workRoot(), s.目录).split(path.sep).join('/'))))) return 1;
      console.log(`命令准备 ${stageSummary(runRecord.stage.slice(start))}`);
      if (frames && segments.length !== 1) throw new UsageError(`--frames 是一段里的帧号，只能选一段：「${p.位置.join(' ')}」对上了 ${segments.length} 段`);
      // 用户 11-06 定：子 Agent 在 worktree 里只出静帧，整段渲染由主 Agent 合并后 --low-priority 排；这里只提醒不拦（改渲染管线本身的活要真渲）
      if (codeRoot().includes(`${path.sep}mc-anim-wt${path.sep}`) && process.env.ANIM_PRIORITY !== 'low')
        console.error('== 提醒：在 worktree 里出片。子 Agent 看效果用 anim still；整段渲染留给主 Agent 合并后用 anim --low-priority film 排（AGENTS.md 工作纪律）');
      // 段缺的当场渲（每段就是成片的一截，出片/渲段.ts）；--rerender 全部重渲
      const stageFrom = runRecord.stage.length;
      const made = await assembleFilm(segments, { level: level, name: filmName, bounds: p.位置, rerender: p.toggles.has('--rerender'), shareVersion: p.toggles.has('--share'), target, loadLimit, pages, ...(trial ? { trial: { frames } } : {}), runRecord });
      if (!trial) await reportFlash(made, runRecord, stageFrom);
    },
  },
};
