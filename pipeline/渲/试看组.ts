// anim still 一次出几组试看参数：--trial '<JSON>'（可重复，一个值也可以是 JSON 数组 = 几组）、--baseline 再出一组不加 --trial 的、--contact 出接触表（拼图.ts）。
// 每组可以起名（用户 11-24 定，接触表只标短名看不懂）：--trial '<名字>=<JSON>'、--baseline-name <名字>；有名字时文件名、接触表、说明用名字。
// 一次会话只打包一次、开一次浏览器；每组开一个新页面：Remotion 在开页时把 envVariables 写进页面（set-props-and-env），
// 模块求值时就读试看参数（细分门槛、着色块这类），同一页里换不了，所以一组一页是最省的。
// 每组 = shell 里的 REMOTION_ANIM_TRIAL（各组都带）浅合并上这一组；基准 = 只有 shell 那份。
import fs from 'node:fs';
import path from 'node:path';
import { UsageError } from '../cli/参数.ts';
import { checkTrialTable, fileSafeName, trialParamParts, trialShortName, type TrialTable } from './试看表.ts';
import { shellTrialTable, trialEnvName, trialTerrain } from './地形注入.ts';

export type TrialGroup = {
  /** 0 起；基准是 0（给了 --baseline 时），其余按命令行顺序 */
  index: number;
  /** 这一组自己加的（不含 shell 那份），短名照它起 */
  delta: TrialTable;
  /** 转给页面的整张表 */
  table: TrialTable;
  shortName: string;
  /** --trial '<名字>=<JSON>'、--baseline-name 起的名字；没起是 undefined */
  name?: string;
  /** 这组要多读的地形包（表里的「地形」） */
  terrain: string[];
  /** 给页面的环境变量：表是空的就不传 */
  env: Record<string, string>;
};

const groupOf = (index: number, delta: TrialTable, base: TrialTable, name: string | undefined): TrialGroup => {
  const table = { ...base, ...delta };
  return {
    index,
    delta,
    table,
    shortName: trialShortName(delta),
    ...(name !== undefined ? { name } : {}),
    terrain: trialTerrain(table),
    env: Object.keys(table).length ? { [trialEnvName]: JSON.stringify(table) } : {},
  };
};

/**
 * 一个 --trial 值拆成名字和 JSON：以 { 或 [ 开头的整个是 JSON；否则第一个「={」或「=[」前面是名字（名字里可以有 =、空格）。
 * JSON 本身总以 { 或 [ 开头，所以和没起名的写法不冲突
 */
export const splitTrialName = (value: string): { name?: string; json: string } => {
  if (/^\s*[{[]/.test(value)) return { json: value };
  const at = value.search(/=\s*[{[]/);
  if (at < 0) throw new UsageError(`--trial 要是 JSON，或 <名字>=<JSON>：${value}`);
  const name = value.slice(0, at).trim();
  if (!name) throw new UsageError(`--trial 的名字是空的：${value}`);
  return { name, json: value.slice(at + 1) };
};

/** --trial 的各个值 → 几组；baseline 时最前面加一组基准（baselineName 是它的名字）。两组短名一样（参数一样）或名字一样报错 */
export const parseTrialGroups = (values: readonly string[], baseline: boolean, base: TrialTable = shellTrialTable(), baselineName?: string): TrialGroup[] => {
  const deltas: { delta: TrialTable; name?: string }[] = [];
  for (const v of values) {
    const { name, json } = splitTrialName(v);
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch (e) {
      throw new UsageError(`--trial 要是 JSON 对象或对象数组（起名写 <名字>=<JSON>）：${(e as Error).message}（${v}）`);
    }
    if (name !== undefined && Array.isArray(parsed)) throw new UsageError(`起了名字的 --trial 只能是一个对象，不能是数组（几组各写一个 --trial）：${v}`);
    for (const t of Array.isArray(parsed) ? parsed : [parsed]) {
      try {
        for (const n of checkTrialTable(t, '--trial')) console.error(`!! ${n}`);
      } catch (e) {
        throw new UsageError((e as Error).message);
      }
      deltas.push({ delta: t as TrialTable, ...(name !== undefined ? { name } : {}) });
    }
  }
  if (!deltas.length) throw new UsageError('--trial 至少给一组');
  if (baselineName !== undefined && !baselineName.trim()) throw new UsageError('--baseline-name 是空的');
  const groups = [...(baseline ? [{ delta: {}, name: baselineName?.trim() }] : []), ...deltas].map((d, i) => groupOf(i, d.delta, base, d.name));
  const seen = new Map<string, number>();
  const seenNames = new Map<string, number>();
  for (const g of groups) {
    const dup = seen.get(g.shortName);
    if (dup !== undefined) throw new UsageError(`第 ${dup} 组和第 ${g.index} 组的参数一样（${g.shortName}）`);
    seen.set(g.shortName, g.index);
    if (g.name === undefined) continue;
    const dupName = seenNames.get(g.name);
    if (dupName !== undefined) throw new UsageError(`第 ${dupName} 组和第 ${g.index} 组的名字一样（${g.name}）`);
    seenNames.set(g.name, g.index);
  }
  return groups;
};

/** 组的标题：起了名用名字，没起用短名 */
export const trialTitle = (g: TrialGroup) => g.name ?? g.shortName;

/** 组的参数写成人看的一行（接触表第二行、说明里用）：不截断，基准写「不加 --trial」 */
export const trialParamLine = (g: TrialGroup) => trialParamParts(g.delta).join('，') || '不加 --trial 的参数';

/** 文件名后缀：-试看<序号>-<名字或短名>（序号让同一帧的几组排在一起、按命令行顺序） */
export const trialSuffix = (g: TrialGroup) => `-试看${g.index}-${g.name !== undefined ? fileSafeName(g.name) : g.shortName}`;

/** 预览夹里的 00-说明.md 底稿（已经有就不动）：每组一个小标题（组号 + 名字或短名），下面是这组的 JSON 和图；末尾留「你的回复：」 */
export const writeTrialReadme = (dir: string, o: { segKey: string; frames: readonly number[]; groups: readonly TrialGroup[]; base: TrialTable; files: (g: TrialGroup) => string[]; contactSheets: string[]; timing?: string }) => {
  const f = path.join(dir, '00-说明.md');
  if (fs.existsSync(f)) return;
  const lines = [`# ${o.segKey} 第 ${o.frames.join('、')} 帧：试看 ${o.groups.length} 组`, ''];
  if (Object.keys(o.base).length) lines.push(`各组都带 shell 里的 ${trialEnvName}：\`${JSON.stringify(o.base)}\``, '');
  if (o.timing) lines.push(o.timing, '');
  for (const g of o.groups) {
    lines.push(`## ${g.index} ${trialTitle(g)}`, '', Object.keys(g.delta).length ? `\`${JSON.stringify(g.delta)}\`` : '不加 --trial 的参数', '');
    for (const file of o.files(g)) lines.push(`![${path.basename(file, '.png')}](${path.basename(file)})`);
    lines.push('');
  }
  if (o.contactSheets.length) {
    lines.push('## 接触表', '');
    for (const c of o.contactSheets) lines.push(`![${path.basename(c, '.png')}](${path.basename(c)})`);
    lines.push('');
  }
  lines.push('你的回复：', '');
  fs.writeFileSync(f, lines.join('\n'));
};
