// anim still 的 --trial、--baseline、--contact（试看组.ts）：命令行这头的解析和出完以后的接触表、说明底稿，放这里不挤进 命令.ts。
// --contact 有 --trial 时每帧一张、各组并排；没有就把这次出的几帧拼成一份，标段内帧和时刻。
import path from 'node:path';
import { UsageError, type ParsedArgs } from '../cli/参数.ts';
import { shellTrialTable } from './地形注入.ts';
import { parseTrialGroups, trialParamLine, trialTitle, writeTrialReadme, type TrialGroup } from './试看组.ts';
import { writeContactSheets, writeGrid, type GridTile } from './拼图.ts';
import { stillExt, type StillImage, type StillVariantDone } from './渲.ts';

export const trialStillFlags = { multiValue: ['--trial'], value: ['--baseline-name'], toggles: ['--baseline', '--contact'] } as const;
export const trialStillUsage = "[--trial '[<名字>=]<JSON>'…] [--baseline | --baseline-name <名字>] [--contact]";
export const trialStillNote =
  `--trial '<JSON>' 一次出几组试看参数（可重复；一个值也可以是 JSON 数组），同一会话只打包一次、开一次浏览器，每组一个新页面；各组并上 shell 里的 REMOTION_ANIM_TRIAL，文件名带 -试看<序号>-<短名>（如 雾曲线.起=0.8），参数名、格式见 anim trial list。每组可起名：--trial '风小（2 m/s）={"主世界海面":{"风速":2}}'（以 { 或 [ 开头的整个当 JSON，否则第一个 ={ 或 =[ 前面是名字；起名的只能是一个对象），起了名文件名用名字（不安全字符换成 _）。--baseline 另出一组不加 --trial 的（序号 0），--baseline-name <名字> 同时给它起名。--contact 另拼接触表：没给 --trial 时把这次出的几帧（连 --also 的段）拼成 00-接触表，每格标段键、段内帧和段内时刻，不用再自己写标签跑 grid；给了 --trial 时每帧一张、各组并排，没起名的格子标组号和短名，起了名的标组号和名字，第二行写参数，整张带段和帧号的标题。要自定标签用 anim preview grid。给了 --trial 时预览夹里没有 00-说明.md 就写一份底稿（每组一个小标题、各组耗时）`;

export type TrialStillPlan = { groups: TrialGroup[]; contact: boolean; done: StillVariantDone[] };

export const trialStillPlan = (p: ParsedArgs): TrialStillPlan | undefined => {
  const values = p.multiValue['--trial'] ?? [];
  if (!values.length) {
    if (p.toggles.has('--baseline')) throw new UsageError('--baseline 要和 --trial 一起给');
    if (p.value['--baseline-name'] !== undefined) throw new UsageError('--baseline-name 要和 --trial 一起给');
    return undefined;
  }
  const baselineName = p.value['--baseline-name'];
  return { groups: parseTrialGroups(values, p.toggles.has('--baseline') || baselineName !== undefined, undefined, baselineName), contact: p.toggles.has('--contact'), done: [] };
};

/** 没给 --trial 的接触表一格：「1-交手:120　2.00 秒」，望远、光影的几份再标后缀。段键、帧号从静帧的文件名取（渲.ts 的 stillFile） */
export const stillTile = (file: string, fps: number): GridTile => {
  const [, segKey, frame, suffix] = /^(.+)-第(\d+)帧(.*)$/.exec(path.parse(file).name)!;
  return { file, name: `${segKey}:${Number(frame)}　${(Number(frame) / fps).toFixed(2)} 秒${suffix ? `　${suffix.replace(/^-/, '')}` : ''}` };
};

export const stillContactSheets = (files: readonly string[], o: { dir: string; fps: number; aspect: number; image: StillImage }) =>
  writeContactSheets(files.map((f) => stillTile(f, o.fps)), { dir: o.dir, ext: stillExt(o.image), aspect: o.aspect });

/** 接触表一格：起了名第一行写名字、第二行写参数；没起名一行组号和短名 */
export const contactTile = (g: TrialGroup, file: string): GridTile =>
  g.name !== undefined ? { file, name: `${g.index}  ${g.name}`, note: trialParamLine(g) } : { file, name: `${g.index}  ${g.shortName}` };

/** 出完：按帧（再按光影、望远的变体）拼接触表，写说明底稿，打各组耗时；返回多出来的文件 */
/** image：这次静帧出的图（Agent 看的 JPEG 接触表也出 JPEG） */
export const finishTrialStills = async (plan: TrialStillPlan, o: { dir: string; segKey: string; frames: readonly number[]; image?: StillImage }): Promise<string[]> => {
  const extra: string[] = [];
  const contactSheets: string[] = [];
  // 没起名的照旧只标组号和短名、不加标题；有一组起了名就加标题
  const named = plan.groups.some((g) => g.name !== undefined);
  if (plan.contact && plan.groups.length > 1) {
    const channelSuffixes = [...new Set(plan.done.map((d) => d.channelSuffix))];
    for (const ch of channelSuffixes)
      for (const [fi, f] of o.frames.entries()) {
        const tiles = plan.done.filter((d) => d.channelSuffix === ch).map((d) => contactTile(d.trial!, d.files[fi]!));
        const out = path.join(o.dir, `${o.segKey}-第${String(f).padStart(4, '0')}帧${ch}-接触表.${stillExt(o.image ?? { format: 'png' })}`);
        await writeGrid({ tiles, title: named ? `${o.segKey} 第 ${f} 帧${ch}` : undefined }, out);
        contactSheets.push(out);
      }
    extra.push(...contactSheets);
  }
  const timing = plan.done.map((d) => `${d.trial!.index} ${trialTitle(d.trial!)}${d.channelSuffix}：${d.seconds.toFixed(1)} 秒`).join('；');
  console.log(`各组出帧（开页到出完）：${timing}`);
  writeTrialReadme(o.dir, {
    segKey: o.segKey,
    frames: o.frames,
    groups: plan.groups,
    base: shellTrialTable(),
    files: (g) => plan.done.filter((d) => d.trial === g).flatMap((d) => d.files),
    contactSheets,
    timing: `各组出帧（开页到出完，不含打包、开浏览器）：${timing}`,
  });
  return extra;
};
