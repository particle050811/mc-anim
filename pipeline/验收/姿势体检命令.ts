// anim verify pose [<选择器…>] [--out <目录>] [--stills <n>]：按作品里的姿势体检表（作品根下名叫 姿势体检.ts 的文件，默认导出 库/角色/姿势体检.ts 的 PoseProfile）
// 逐帧逐人查方块人的姿势（用户 12-05 要「各种肢体动作上都显得比较自然，接近现实里面人类的样子」，照碰撞体检一键排查）：关节超出真人活动度、肘膝反关节、看着怪的组合、
// 四肢穿身、关节突跳、一闪而过、脚滑、重心出脚。每段一张表（按看得见的分排，观众看得见的在前）、汇总表、JSON；--stills n 把看得见的最差 n 帧照 anim still 的路渲出来附进报告（过渲染闸）。
// 不给 --stills 时只读代码、不渲染、不过闸：体检表连同 库/角色/姿势体检.ts 用 esbuild 打包在本进程跑（同 verify collide）。有看得见的问题时退出码 1。
import fs from 'node:fs';
import path from 'node:path';
import type { PoseFinding, PoseFindingKind, PoseSegmentAudit } from '../../库/角色/姿势体检.ts';
import { parseArgs, UsageError } from '../cli/参数.ts';
import { workName, workRoot } from '../环境/作品.ts';
import { draftRoot } from '../环境/配置.ts';
import { codeRoot, commitStatus } from '../环境/路径.ts';
import { matchAcceptSelector, selectSegs } from '../清单/清单.ts';
import { renderStillBatch } from '../渲/渲.ts';
import { readWorkAssetLock } from '../资产/资产锁.ts';
import { importBundled } from '../源码/打包加载.ts';
import { utcMonthDayTime, type RunRecord } from '../运行记录/记录.ts';

export const poseUsage = 'verify pose [<选择器…>] [--out <目录>] [--stills <n>]';
type ProfileRun = { file: string; name: string; notes: readonly string[]; segments: PoseSegmentAudit[] };
const kindOrder: PoseFindingKind[] = ['超出活动度', '反关节', '空中坐姿', '半空跪', '团身没收腹', '深蹲上身直', '腾空直腿', '两腿对称', '两臂对称', '肢体穿身', '关节突跳', '一闪而过', '脚滑', '重心出脚'];
/** 看得见：同 库/角色/姿势体检.ts 的 isVisible（打包进来的那份在体检表那边，这里只要个判法）：在画里 3 帧以上（突跳、一闪而过、脚滑 1 帧）、占画面高 6% 以上 */
const eventKinds: ReadonlySet<PoseFindingKind> = new Set(['关节突跳', '一闪而过', '脚滑']);
const visible = (f: PoseFinding) => f.seen >= (eventKinds.has(f.kind) ? 1 : 3) && f.share >= 0.06;

/** 作品根下的姿势体检表 */
export const findPoseProfiles = (root: string): string[] => {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) {
        if (!['node_modules', '.git'].includes(e.name)) walk(path.join(dir, e.name));
      } else if (e.name === '姿势体检.ts') out.push(path.join(dir, e.name));
    }
  };
  walk(root);
  return out.sort();
};

const runProfile = async (file: string, keys: readonly string[] | undefined): Promise<ProfileRun> => {
  const q = JSON.stringify;
  const engine = path.join(codeRoot(), '库', '角色', '姿势体检.ts');
  const m = await importBundled(
    { contents: `import profile from ${q(file)};\nimport { auditPoseProfile } from ${q(engine)};\nexport const run = (keys) => ({ name: profile.name, notes: profile.notes ?? [], segments: auditPoseProfile(profile, keys) });\n`, resolveDir: path.dirname(file) },
    { codeRoot: codeRoot(), lock: readWorkAssetLock(workRoot()) },
  );
  return { file, ...(m.run as (k?: readonly string[]) => Omit<ProfileRun, 'file'>)(keys) };
};

const fmtValue = (f: PoseFinding) => (f.unit === '像素' || f.unit === '格' || f.unit === '格/秒' ? `${f.worst.toFixed(2)} ${f.unit}` : `${f.worst.toFixed(0)}${f.unit}`);
const frames = (f: PoseFinding) => `${f.first}${f.last > f.first ? `–${f.last}` : ''}`;
const shotsOf = (f: PoseFinding) => (f.shots.length > 1 ? `${f.shot}（共 ${f.shots.length} 镜）` : f.shot);
const cell = (s: string) => s.replace(/\|/g, '｜');

const segmentTable = (seg: PoseSegmentAudit, stills: ReadonlyMap<string, string>, outDir: string): string[] => {
  const lines = [`## ${seg.key}（${seg.sec} 秒，${seg.frames} 帧）`, ''];
  if (!seg.findings.length) return [...lines, '没查出问题。', ''];
  const seen = seg.findings.filter(visible), hidden = seg.findings.filter((f) => !visible(f));
  const table = (list: readonly PoseFinding[]) => [
    '| 级 | 问题 | 谁 | 关节 | 镜 | 段内帧 | 最坏帧 | 帧数 | 画里 | 占画面 | 值 | 最坏帧的关节值 | 为什么怪 |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...list.map((f) => `| ${f.level} | ${f.kind} | ${f.who} | ${f.joint} | ${shotsOf(f)} | ${frames(f)} | ${f.worstFrame} | ${f.frames} | ${f.seen} | ${(f.share * 100).toFixed(0)}% | ${fmtValue(f)} | ${cell(f.values)} | ${cell(f.why)} |`),
    '',
  ];
  if (seen.length) lines.push(`看得见的（画里 3 帧以上、占画面高 6% 以上），按分排（占画面 × 画里帧数 × 扎眼程度，见开头）：`, '', ...table(seen));
  if (hidden.length) lines.push(`看不见或太小的（${hidden.length} 条，先不急）：`, '', ...table(hidden));
  const shown = seen.filter((f) => stills.has(`${seg.key}|${f.worstFrame}`));
  for (const f of shown) lines.push(`![${seg.key} 第 ${f.worstFrame} 帧 ${f.who} ${f.kind}](${path.relative(outDir, stills.get(`${seg.key}|${f.worstFrame}`)!)})`, '');
  return lines;
};

const countRow = (seg: PoseSegmentAudit) => {
  const seen = seg.findings.filter(visible);
  const n = (k: PoseFindingKind) => {
    const all = seg.findings.filter((f) => f.kind === k).length;
    const v = seen.filter((f) => f.kind === k).length;
    return all ? `${v}/${all}` : '';
  };
  return `| ${seg.key} | ${seen.filter((f) => f.level === '问题').length} | ${seen.filter((f) => f.level === '提示').length} | ${seg.findings.length} | ${kindOrder.map(n).join(' | ')} |`;
};

/** 排序的分：同 库/角色/姿势体检.ts 的 scoreOf（各段的表已经按它排好，这里跨段挑最差的几帧要再算一遍） */
const severity: Record<PoseFindingKind, number> = { '空中坐姿': 3, '半空跪': 3, '反关节': 3, '团身没收腹': 2, '超出活动度': 1, '关节突跳': 1, '一闪而过': 2, '肢体穿身': 1, '脚滑': 1, '重心出脚': 1, '深蹲上身直': 0.7, '腾空直腿': 0.7, '两腿对称': 0.5, '两臂对称': 0.5 };
const scoreOf = (f: PoseFinding) => {
  const kindFactor = f.kind === '肢体穿身' ? Math.min(3, Math.max(0.5, f.worst / 2)) : (f.kind === '超出活动度' || f.kind === '关节突跳') && f.level === '问题' ? 2 : severity[f.kind];
  return kindFactor * (f.level === '问题' ? 1 : 0.4) * f.share * (eventKinds.has(f.kind) ? 8 : Math.min(20, f.seen));
};
/** 最差的几帧：看得见的，按分排；同一段挨着的帧只算一次 */
const worstFrames = (segments: readonly PoseSegmentAudit[], n: number) => {
  const all = segments.flatMap((seg) => seg.findings.filter(visible).map((f) => ({ seg: seg.key, f })));
  all.sort((a, b) => scoreOf(b.f) - scoreOf(a.f));
  const picked: typeof all = [];
  for (const x of all) if (picked.length < n && !picked.some((p) => p.seg === x.seg && Math.abs(p.f.worstFrame - x.f.worstFrame) < 3)) picked.push(x);
  return picked;
};

export const runPoseAudit = async (args: string[], runRecord?: RunRecord) => {
  const parsed = parseArgs(args, { value: ['--out', '--stills'] });
  const keys = parsed.位置.length ? (await selectSegs(parsed.位置)).map((s) => s.key) : undefined;
  const stillCount = parsed.value['--stills'] === undefined ? 0 : Number(parsed.value['--stills']);
  if (!Number.isInteger(stillCount) || stillCount < 0) throw new UsageError(`--stills 要是非负整数：${parsed.value['--stills']}`);
  const files = findPoseProfiles(workRoot());
  if (!files.length) throw new UsageError(`作品「${workName()}」里没有姿势体检表（作品根下名叫 姿势体检.ts 的文件，默认导出 库/角色/姿势体检.ts 的 PoseProfile）`);
  const runs: ProfileRun[] = [];
  for (const file of files) runs.push(await runProfile(file, keys));
  const segments = runs.flatMap((r) => r.segments);
  if (keys && !segments.length) throw new UsageError(`选的段（${keys.join('、')}）都不在姿势体检表里：${runs.map((r) => `${r.name} 管 ${r.segments.length} 段`).join('、')}`);

  const outDir = parsed.value['--out'] ? path.resolve(parsed.value['--out']) : path.join(draftRoot(), `${utcMonthDayTime()}-工作-姿势体检`);
  fs.mkdirSync(outDir, { recursive: true });
  const worst = worstFrames(segments, Math.max(stillCount, 12));
  // 渲最差的几帧（同 anim still：每段一个会话，过渲染闸）
  const stills = new Map<string, string>();
  if (stillCount && worst.length) {
    const bySeg = new Map<string, number[]>();
    for (const w of worst.slice(0, stillCount)) bySeg.set(w.seg, [...(bySeg.get(w.seg) ?? []), w.f.worstFrame]);
    const requests = (await selectSegs([...bySeg.keys()], matchAcceptSelector)).map((segment) => ({ segment, frames: bySeg.get(segment.key)! }));
    const files = await renderStillBatch(requests, '视频', outDir, runRecord);
    let index = 0;
    for (const { segment, frames } of requests) {
      for (const frame of frames) stills.set(`${segment.key}|${frame}`, files[index++]!);
    }
  }
  const commit = commitStatus();
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const total = (pick: (f: PoseFinding) => boolean) => segments.reduce((s, seg) => s + seg.findings.filter(pick).length, 0);
  const md = [
    `# 姿势体检：${runs.map((r) => r.name).join('、')}`,
    '',
    `${stamp} UTC，代码 ${commit ? `${commit.commit.slice(0, 8)}${commit.dirty ? '（工作区有没提交的改动）' : ''}` : '（不在 git 里）'}，\`anim ${poseUsage}\`。`,
    '',
    `看得见的问题 ${total((f) => visible(f) && f.level === '问题')} 条、看得见的提示 ${total((f) => visible(f) && f.level === '提示')} 条，一共 ${total(() => true)} 条。`,
    '',
    '- 排序：在画面上最大占几成 × 在画里几帧（封顶 20 帧；突跳、一闪而过、脚滑按 8 帧算）× 扎眼程度（坐在空中、跪在半空、反关节 3，团身没收腹、一闪而过、真人做不到的角度、一帧跳过去 2，穿身按插进去的像素 ÷ 2，别的 1 以下；提示再乘 0.4）。',
    '- 段内帧就是 `anim still <段> <帧>` 的帧号；「画里」是这一条的那几帧里这一节（关节那一节、穿插的两节）在画面里的帧数，「占画面」是这个人在画面上最高占画面高几成；画里 3 帧以上（突跳、一闪而过、脚滑这种一下子的事 1 帧）、占 6% 以上算看得见。',
    '- 关节约定同 库/角色/骨架.tsx：腿、臂正 = 往前抬，knee 小腿往后折，elbow 前臂往前折，roll 正 = 往中线收，twist 正 = 胸口转向左，pitch 负 = 前倾，headPitch 正 = 抬头。「大腿（世界）」「小腿」是这一节在身子的竖直面里离竖直往下转了多少（往前为正）。',
    '- 超出活动度：照 AAOS《Joint Motion: Method of Measuring and Recording》（1965）正常活动度换成骨架的角；过软限记提示（少见、要练过），过硬限记问题（真人做不到）。髋屈 125/140（躯干一整块，腰椎前屈算在里面）、髋伸 30/45、髋外展 45/70、内收 30/45、髋旋 45/65、膝屈 140/155、肩前屈过头 185/200、肩后伸 60/75、肩水平内收 140/155、肘屈 150/160、脊柱扭转 45/60、仰头 55/70、低头 50/65、转头 70/85（°）。',
    '- 反关节：肘、膝往反方向折（过伸），5° 以上提示、10° 以上问题。',
    '- 看着怪的组合（腾空 = 身上最低处离地 0.18 格以上；翻跟头一帧转 4° 以上时按朝向判的不查）：空中坐姿（腾空、上身离竖直 30° 以内、两大腿往前抬 25～110°、髋屈不过 105°、两膝弯过 55°、小腿往下垂）、半空跪（腾空、大腿竖着、两膝弯过 70°、小腿往后折平）、团身没收腹（腾空、两髋屈过 95°、两膝过 100°、上身前倾不到 12°）、深蹲上身直（脚撑地、两膝过 95°、两髋屈过 70°、上身前倾不到 20°）、腾空直腿（两膝不到 12°、大腿竖着，撑 0.15 秒）、两腿对称、两臂对称（左右差 5° 以内、弯着或举着，撑 0.25 秒）。',
    '- 肢体穿身：各节按方盒（头 8 宽、身子 8 宽、四肢 4×4），两两用分离轴求插进去多深；肩、髋挨着的只拿远端半截比，同一条胳膊腿的上下两节不比。1 像素以上提示、2 像素以上问题。',
    '- 关节突跳：一帧转过 35～45°（各关节不同，真人最快一帧 25～40°），切镜那一帧记提示；整个人转身（yaw 60°/帧）、翻跟头（pitch 50°/帧）快过了也只记提示（是编排的快慢）。一闪而过：离开 25° 以上、3 帧以内又回来。',
    '- 脚滑：撑地的脚（脚底离地 0.12 格以内）一次着地累计滑 0.1 格以上、有一帧挪 0.012 格以上，快过 3 格/秒记问题；整个人快过 3 格/秒、脚跟着身子一起走的（急刹铲地、挨打铲地，或者站着飘过去没迈腿）记提示。重心出脚：站定（重心水平不到 1 格/秒、加速度不到 6 格/秒²）撑 6 帧以上，重心（各节质量照 Winter 第 4 版表 4.1）投到地上离撑地那一块 0.06 格以上提示、0.15 格以上问题。',
    ...runs.flatMap((r) => r.notes.map((n) => `- ${r.name}：${n}`)),
    '',
    '## 汇总',
    '',
    '各种问题写「看得见的/全部」条数。',
    '',
    `| 段 | 看得见的问题 | 看得见的提示 | 全部 | ${kindOrder.join(' | ')} |`,
    `|---|---|---|---|${kindOrder.map(() => '---').join('|')}|`,
    ...segments.map(countRow),
    '',
    '## 最差的几帧',
    '',
    '| 段 | 帧 | 谁 | 问题 | 关节 | 值 | 看一眼 |',
    '|---|---|---|---|---|---|---|',
    ...worst.map(({ seg, f }) => `| ${seg} | ${f.worstFrame} | ${f.who} | ${f.kind} | ${f.joint} | ${fmtValue(f)} | ${stills.has(`${seg}|${f.worstFrame}`) ? `![](${path.relative(outDir, stills.get(`${seg}|${f.worstFrame}`)!)})` : `\`anim still ${seg} ${f.worstFrame} --to-preview 工作-姿势-${seg}\``} |`),
    '',
    ...segments.flatMap((seg) => segmentTable(seg, stills, outDir)),
  ];
  const mdFile = path.join(outDir, '姿势体检.md'), jsonFile = path.join(outDir, '姿势体检.json');
  fs.writeFileSync(mdFile, md.join('\n'), 'utf8');
  const json = {
    version: 1,
    generatedAt: new Date().toISOString(),
    commit: commit?.commit ?? null,
    dirty: commit?.dirty ?? null,
    work: workName(),
    profiles: runs.map((r) => ({ file: path.relative(codeRoot(), r.file).split(path.sep).join('/'), name: r.name, notes: r.notes, segments: r.segments.map((seg) => ({ ...seg, findings: seg.findings.map((f) => ({ ...f, visible: visible(f) })) })) })),
  };
  fs.writeFileSync(jsonFile, JSON.stringify(json, null, 1) + '\n', 'utf8');

  let problems = 0;
  for (const seg of segments) {
    const seen = seg.findings.filter(visible);
    problems += seen.filter((f) => f.level === '问题').length;
    const byKind = kindOrder.map((k) => [k, seen.filter((f) => f.kind === k).length] as const).filter(([, n]) => n);
    console.log(`${seg.key}：${byKind.length ? `看得见的 ${byKind.map(([k, n]) => `${k} ${n}`).join('、')}` : '看得见的没查出问题'}（全部 ${seg.findings.length} 条）`);
  }
  console.log(`\n报告：${mdFile}\nJSON：${jsonFile}`);
  return problems ? 1 : 0;
};
