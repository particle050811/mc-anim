// anim verify collide [<选择器…>] [--out <目录>] [--splice <拼接表.tsv>]：按作品里的碰撞体检表（作品根下名叫 碰撞体检.ts 的文件，默认导出 engine/anim/碰撞体检.ts 的 CollisionProfile）
// 逐帧查穿模、站着时悬空陷地、撞了没碎、刀穿身、镜头入墙贴墙、主体被挡、前景挡屏，按刀的每一下查砍中够不着、碎早了、火花离刀（问题），主体太小、出画、方块数据管不到（提示），
// 每段出一张表（Markdown，刀的几种单列一张）和一份 JSON 给程序用。
// 只读代码：不渲染、不过闸。体检表连同 engine/anim/碰撞体检.ts 用 esbuild 打包在本进程跑（源码/打包加载.ts，和 verify motion 一样），渲染代码不引它们，改了不动段指纹。
// 默认出到 <数据根>/run/草稿/<UTC>-工作-碰撞体检/；--splice 给成片的 拼接表.tsv 就多一列全片帧。有不止一两帧的问题时退出码 1。
import fs from 'node:fs';
import path from 'node:path';
import type { CollisionFinding, FindingKind, SegmentAudit } from '../../engine/anim/碰撞体检.ts';
import { parseArgs, UsageError } from '../cli/参数.ts';
import { workName, workRoot } from '../环境/作品.ts';
import { draftRoot } from '../环境/配置.ts';
import { sweepDraftsOnce } from '../环境/草稿.ts';
import { codeRoot, commitStatus } from '../环境/路径.ts';
import { selectSegs } from '../清单/清单.ts';
import { readWorkAssetLock } from '../资产/资产锁.ts';
import { importBundled } from '../源码/打包加载.ts';
import { utcMonthDayTime } from '../运行记录/记录.ts';

export const collideUsage = 'verify collide [<选择器…>] [--out <目录>] [--splice <拼接表.tsv>]';
type ProfileRun = { file: string; name: string; notes: readonly string[]; segments: SegmentAudit[] };

const problemOrder: FindingKind[] = ['穿模', '陷地', '悬空', '撞了没碎', '刀穿身', '砍中够不着', '碎早了', '火花离刀', '镜头入墙', '镜头贴墙', '主体被挡', '前景挡屏'];
const hintOrder: FindingKind[] = ['主体太小', '主体出画', '范围外'];
/** 刀的几种：报告里单列一张 */
const bladeKinds: ReadonlySet<FindingKind> = new Set(['刀穿身', '砍中够不着', '碎早了', '火花离刀']);
/** 按事件记的（撞上、砍中那一下），本来就只有一帧 */
const eventKinds: ReadonlySet<FindingKind> = new Set(['撞了没碎', '砍中够不着', '碎早了', '火花离刀']);
/** 不到这么多帧的算「一闪而过」，单列、不算进退出码；按事件记的不算 */
const briefFrames = 3;
const isBrief = (f: CollisionFinding) => !eventKinds.has(f.kind) && f.frames < briefFrames;

/** 作品根下的碰撞体检表 */
export const findCollisionProfiles = (root: string): string[] => {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) {
        if (!['node_modules', '.git'].includes(e.name)) walk(path.join(dir, e.name));
      } else if (e.name === '碰撞体检.ts') out.push(path.join(dir, e.name));
    }
  };
  walk(root);
  return out.sort();
};

const runProfile = async (file: string, keys: readonly string[] | undefined): Promise<ProfileRun> => {
  const q = JSON.stringify;
  const engine = path.join(codeRoot(), 'engine', 'anim', '碰撞体检.ts');
  const m = await importBundled(
    { contents: `import profile from ${q(file)};\nimport { auditProfile } from ${q(engine)};\nexport const run = (keys) => ({ name: profile.name, notes: profile.notes ?? [], segments: auditProfile(profile, keys) });\n`, resolveDir: path.dirname(file) },
    { codeRoot: codeRoot(), lock: readWorkAssetLock(workRoot()) },
  );
  return { file, ...(m.run as (k?: readonly string[]) => Omit<ProfileRun, 'file'>)(keys) };
};

/** 拼接表.tsv（段、全片起帧两列）→ 段键 → 全片起帧 */
const readSplice = (file: string): Map<string, number> => {
  const [head, ...rows] = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => l.split('\t'));
  const keyCol = head!.indexOf('段'), startCol = head!.indexOf('全片起帧');
  if (keyCol < 0 || startCol < 0) throw new UsageError(`${file} 没有「段」「全片起帧」两列（anim film 出的 拼接表.tsv）`);
  return new Map(rows.map((r) => [r[keyCol]!, Number(r[startCol])]));
};

const fmtSec = (frame: number, fps: number) => (frame / fps).toFixed(2);
// 刀在鞘里（记了刀的这一下、刀没出鞘）值是 Infinity，JSON 里是 null
const fmtValue = (f: CollisionFinding) => (!Number.isFinite(f.worst) ? '—' : f.unit === '%' ? `${f.worst.toFixed(0)}%` : `${f.worst.toFixed(2)} ${f.unit}`);
const fmtCells = (f: CollisionFinding) => f.cells.slice(0, 4).map((c) => `(${c.join(', ')})`).join(' ') + (f.cells.length > 4 ? ' …' : '');
const whoOf = (f: CollisionFinding) => `${f.who}${f.part ? `（${f.part}）` : ''}`;

const segmentTable = (seg: SegmentAudit, fps: number, filmStart: number | undefined): string[] => {
  const solid = seg.findings.filter((f) => !isBrief(f));
  const rows = solid.filter((f) => f.kind !== '撞了没碎' && !bladeKinds.has(f.kind));
  const blade = solid.filter((f) => bladeKinds.has(f.kind));
  const brief = seg.findings.filter(isBrief);
  const film = filmStart !== undefined;
  const lines = [`## ${seg.key}（${seg.sec} 秒，${seg.frames} 帧${film ? `，全片第 ${filmStart} 帧起` : ''}）`, ''];
  if (!seg.findings.length) lines.push('没查出问题。', '');
  const impacts = solid.filter((f) => f.kind === '撞了没碎');
  if (impacts.length) {
    lines.push('撞了没碎：', '', `| 段内帧 | 最快帧 |${film ? ' 全片帧 |' : ''} 谁（碰到的部位） | 镜 | 帧数 | 画里 | 速度 | 哪几格（游戏坐标） | 方块；建议 |`);
    lines.push(`|---|---|${film ? '---|' : ''}---|---|---|---|---|---|---|`);
    for (const f of impacts)
      lines.push(`| ${f.first}–${f.last} | ${f.worstFrame} |${film ? ` ${filmStart! + f.worstFrame} |` : ''} ${whoOf(f)} | ${f.shot} | ${f.frames} | ${f.seen ?? ''} | ${fmtValue(f)} | ${fmtCells(f)} | ${f.hint ?? ''} |`);
    lines.push('');
  }
  if (blade.length) {
    lines.push('刀：', '', `| 问题 | 段内帧 | 最坏帧 |${film ? ' 全片帧 |' : ''} 谁（哪一下、刀进哪） | 镜 | 帧数 | 画里 | 值 | 说明 | 哪几格（游戏坐标） |`);
    lines.push(`|---|---|---|${film ? '---|' : ''}---|---|---|---|---|---|---|`);
    for (const f of blade)
      lines.push(`| ${f.kind} | ${f.first}${f.last > f.first ? `–${f.last}` : ''} | ${f.worstFrame} |${film ? ` ${filmStart! + f.worstFrame} |` : ''} ${whoOf(f)} | ${f.shot} | ${f.frames} | ${f.seen ?? ''} | ${fmtValue(f)} | ${f.hint ?? ''} | ${fmtCells(f)} |`);
    lines.push('');
  }
  if (rows.length) {
    lines.push(`| 级 | 问题 | 谁 | 镜 | 段内秒 | 段内帧 | 帧数 | 画里 | 最深 / 值 | 最坏帧 |${film ? ' 全片帧 |' : ''} 哪几格（游戏坐标） |`);
    lines.push(`|---|---|---|---|---|---|---|---|---|---|${film ? '---|' : ''}---|`);
    for (const f of rows)
      lines.push(`| ${f.level} | ${f.kind} | ${whoOf(f)} | ${f.shot} | ${fmtSec(f.first, fps)}–${fmtSec(f.last + 1, fps)} | ${f.first}–${f.last} | ${f.frames} | ${f.seen ?? ''} | ${fmtValue(f)} | ${f.worstFrame} |${film ? ` ${filmStart! + f.worstFrame} |` : ''} ${fmtCells(f)} |`);
    lines.push('');
  }
  if (brief.length) lines.push(`一闪而过（不到 ${briefFrames} 帧）：${brief.map((f) => `${f.kind} ${whoOf(f)} 第 ${f.first}${f.last > f.first ? `–${f.last}` : ''} 帧 ${fmtValue(f)}`).join('；')}`, '');
  lines.push(`主体：${seg.subjects.map((s) => `${s.shot} ${s.who ?? '（没有）'}`).join('、')}`, '');
  return lines;
};

const countRow = (seg: SegmentAudit) => {
  const solid = seg.findings.filter((f) => !isBrief(f));
  const n = (k: FindingKind) => solid.filter((f) => f.kind === k).length;
  return `| ${seg.key} | ${problemOrder.map((k) => n(k) || '').join(' | ')} | ${hintOrder.map((k) => n(k) || '').join(' | ')} | ${seg.findings.filter(isBrief).length || ''} |`;
};

export const runCollisionAudit = async (args: string[]) => {
  const parsed = parseArgs(args, { value: ['--out', '--splice'] });
  const keys = parsed.位置.length ? (await selectSegs(parsed.位置)).map((s) => s.key) : undefined;
  const files = findCollisionProfiles(workRoot());
  if (!files.length) throw new UsageError(`作品「${workName()}」里没有碰撞体检表（作品根下名叫 碰撞体检.ts 的文件，默认导出 engine/anim/碰撞体检.ts 的 CollisionProfile）`);
  const splice = parsed.value['--splice'] ? readSplice(path.resolve(parsed.value['--splice'])) : null;
  const runs: ProfileRun[] = [];
  for (const file of files) runs.push(await runProfile(file, keys));
  const segments = runs.flatMap((r) => r.segments);
  if (keys && !segments.length) throw new UsageError(`选的段（${keys.join('、')}）都不在碰撞体检表里：${runs.map((r) => `${r.name} 管 ${r.segments.length} 段`).join('、')}`);

  if (!parsed.value['--out']) sweepDraftsOnce();
  const outDir = parsed.value['--out'] ? path.resolve(parsed.value['--out']) : path.join(draftRoot(), `${utcMonthDayTime()}-工作-碰撞体检`);
  fs.mkdirSync(outDir, { recursive: true });
  const commit = commitStatus();
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const fps = 60;
  const md = [
    `# 碰撞体检：${runs.map((r) => r.name).join('、')}`,
    '',
    `${stamp} UTC，代码 ${commit ? `${commit.commit.slice(0, 8)}${commit.dirty ? '（工作区有没提交的改动）' : ''}` : '（不在 git 里）'}，\`anim ${collideUsage}\`。`,
    '',
    '- 段内帧就是 `anim still <段> <帧>` 的帧号，段内秒是画面秒（打击停顿也算在里面）；格是游戏坐标，同 `anim world block` 和编排里的 `G4(x, y, z)`。',
    '- 撞了没碎（用户 12-05）：人、怪够快（值是速度，格/秒）、身子贴上没碎的实心，前后一小段时间附近又没有方块碎；脚踩地面不算，被打飞砸地、滑过台阶、撞墙、擦墙算。「方块；建议」是碰到的方块和建议补成什么，只是建议。',
    '- 刀（用户 12-05「刀的碰撞检查，方便一键排查所有问题」）：刀穿身（逐帧：刀身中心线插进别人身上的方盒多深，手臂算；这一刻前后没在砍他的才报）；按刀的每一下（戏里记的刀砍、磕箭、交锋、劈炮、连鞘抽、砍盾碎盾、斩击弧）：砍中够不着（这一刻刀离目标表面多远）、碎早了（打碎打死劈开的那一下刀还没碰上目标，「说明」里写刀晚几帧才到）、火花离刀（刀够着了：火花、刀刃上那一溜火花、裂纹起点、斩击弧弧头离刀身多远；劈开的炮炸点离劈开处多远。值是超得最多的那样）。阈值、怎么认目标见体检表的说明。',
    '- 问题：穿模（身子插进方块多深）、陷地、悬空（站着时脚底离地面，格）、镜头入墙（镜头点陷进方块多深）、镜头贴墙（视锥里近裁面前不到 0.2 米就碰到方块，值是近裁面到方块多远；镜头背后、旁边的墙不算）、主体被挡（镜头到主体胸口、头两条线都被方块挡住，值是挡住处离镜头多远）、前景挡屏（镜头到主体的前一半、离主体 1 米以上的方块挡住画面的占比，朝上的地面不算）。挡视线时镜头所在的那片实心不算（从里面看得穿），栅栏、玻璃板、铁栏杆、梯子不算。',
    '- 「画里」：穿模、陷地、悬空、刀穿身那几帧里，这个人有几帧在画面里（身上哪一块投进了画框，被挡没挡不管）；刀的每一下是打中点在不在画里（1、0）；0 = 这一镜看不见，先不急。',
    '- 提示：主体太小（投到画面上的高不到画面高 6%）、主体出画（胸口、头都不在画面里，值是近的那个离画面中心多远，100% = 画面边，在镜头背后记 100%）、范围外（方块数据管不到，没查）。',
    `- 同一种问题隔开不超过 2 帧的并成一行；不到 ${briefFrames} 帧的单列在「一闪而过」里，不算进退出码。`,
    ...runs.flatMap((r) => r.notes.map((n) => `- ${r.name}：${n}`)),
    '',
    '## 汇总（行数）',
    '',
    `| 段 | ${problemOrder.join(' | ')} | ${hintOrder.join(' | ')} | 一闪而过 |`,
    `|---|${[...problemOrder, ...hintOrder].map(() => '---').join('|')}|---|`,
    ...segments.map(countRow),
    '',
    ...segments.flatMap((seg) => segmentTable(seg, fps, splice?.get(seg.key))),
  ];
  const mdFile = path.join(outDir, '碰撞体检.md'), jsonFile = path.join(outDir, '碰撞体检.json');
  fs.writeFileSync(mdFile, md.join('\n'), 'utf8');
  const json = {
    version: 1,
    generatedAt: new Date().toISOString(),
    commit: commit?.commit ?? null,
    dirty: commit?.dirty ?? null,
    work: workName(),
    fps,
    profiles: runs.map((r) => ({
      file: path.relative(codeRoot(), r.file).split(path.sep).join('/'),
      name: r.name,
      notes: r.notes,
      segments: r.segments.map((seg) => ({
        ...seg,
        ...(splice?.has(seg.key) ? { filmStart: splice.get(seg.key) } : {}),
        findings: seg.findings.map((f) => ({ ...f, firstSec: f.first / fps, lastSec: (f.last + 1) / fps, brief: isBrief(f) })),
      })),
    })),
  };
  fs.writeFileSync(jsonFile, JSON.stringify(json, null, 1) + '\n', 'utf8');

  let problems = 0;
  for (const seg of segments) {
    const solid = seg.findings.filter((f) => !isBrief(f));
    const byKind = [...problemOrder, ...hintOrder].map((k) => [k, solid.filter((f) => f.kind === k).length] as const).filter(([, n]) => n);
    problems += solid.filter((f) => f.level === '问题').length;
    console.log(`${seg.key}：${byKind.length ? byKind.map(([k, n]) => `${k} ${n}`).join('、') : '没查出问题'}${seg.findings.some(isBrief) ? `（另有一闪而过 ${seg.findings.filter(isBrief).length}）` : ''}`);
  }
  console.log(`\n报告：${mdFile}\nJSON：${jsonFile}`);
  return problems ? 1 : 0;
};
