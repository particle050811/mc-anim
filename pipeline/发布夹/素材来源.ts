// 开发布夹时列「这一版用了谁的东西」：各段指纹记的资产按来源合并（模组按 jar，手工登记的按出处），许可照 jars.toml 和资产表，文案里没写到的模组标出来。
// 起因：投稿提醒以前写死成应力转动的（Jade 要署名），别的作品开夹也照打；雪傀儡那版（12-22）临时翻资产表凑，还漏了一位模组作者。
// 不列 Minecraft 原版；手工登记的只列要留心的（没授权、没核清、不能商用、要署名）；几家拼的共用图集单列一条。作者名从本机的 jar 里读，简介署名照它写全。
import { tryRun } from '../环境/子进程.ts';
import type { JarRecord } from '../取材/清单.ts';
import { defaultParts, inheritLicense, licenseTable } from '../取材/许可.ts';
import type { AssetEntry } from '../资产/资产表.ts';

export type MaterialSource = { who: string; count: number; license: string; care: string[]; mentioned: boolean | null };

const vanilla = 'LicenseRef-Minecraft-EULA';
/** 许可里要提醒人的地方 */
const careOf = (license: string): string[] => [
  ...(license.includes('All-Rights-Reserved') ? ['保留所有权利，没拿到授权'] : []),
  ...(/待定|待核|Unverified/.test(license) ? ['许可没核清'] : []),
  ...(/-NC\b/.test(license) ? ['不能商用'] : []),
  ...(/CC-BY\b/.test(license) ? ['要署名'] : []),
];

/** 文案里写没写到这个模组：显示名拆成词，有一个认得出的词在就算 */
const mentions = (blurb: string, name: string) => {
  const words = name.split(/[\s（）()]+/).filter((w) => /[\u4e00-\u9fff]{2,}/.test(w) || (/^[A-Za-z'’-]{4,}$/.test(w) && !/^(the|mod|mods|craft|minecraft)$/i.test(w)));
  const text = blurb.toLowerCase();
  return words.some((w) => text.includes(w.toLowerCase()));
};

const samePrefix = (a: string, b: string) => {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
};
/** 出处开头至少这么多字一样的并成一条（同一个仓库里拿的几张图） */
const minSamePrefix = 12;
const maxNameLength = 80;

/** authors：jar id → 模组自己写的作者，不知道就不给 */
export const materialSources = (assetIds: Iterable<string>, registry: ReadonlyMap<string, AssetEntry>, jars: Iterable<Omit<JarRecord, 'dest'>>, blurb: string, authors: (jarId: string) => string | undefined = () => undefined): MaterialSource[] => {
  const jarList = [...jars];
  const names = new Map(jarList.map((j) => [j.id, j.displayName ?? j.id]));
  const table = licenseTable(jarList);
  const byJar = new Map<string, { count: number; licenses: Set<string> }>();
  const atlases: MaterialSource[] = [];
  const byHand: { source: string; license: string; count: number }[] = [];
  for (const id of [...new Set(assetIds)].sort()) {
    const e = registry.get(id);
    if (!e || e.license === vanilla) continue;
    const extracted = /^提取:([^@]+)@([0-9a-f+]+)$/.exec(e.source);
    if (!extracted) {
      if (careOf(e.license).length) byHand.push({ source: e.source.replace(/^(手工|派生):/, ''), license: e.license, count: 1 });
      continue;
    }
    const parts = [...new Set(extracted[2]!.split('+'))].flatMap((sha) => {
      const { license } = inheritLicense(`提取:x@${sha}`, defaultParts(e.category), table);
      return license === vanilla ? [] : [{ jar: table.get(sha)?.id, license: license ?? '许可待核' }];
    });
    // 几家拼的共用图集：画面里不一定拍到每一家，不一家家列
    if (parts.length > 1) {
      const who = parts.map((p) => (p.jar && names.get(p.jar)) ?? '认不出的 jar');
      atlases.push({ who: `${id}，由 ${who.slice(0, 3).join('、')}${who.length > 3 ? ` 等 ${who.length} 家` : ' '}拼成`, count: 1, license: e.license, care: ['画面里拍到哪家的就写哪家'], mentioned: null });
      continue;
    }
    const key = parts[0]?.jar ?? extracted[1]!;
    const row = byJar.get(key) ?? { count: 0, licenses: new Set<string>() };
    row.count++;
    row.licenses.add(parts[0]?.jar ? parts[0].license : e.license);
    byJar.set(key, row);
  }
  const grouped: typeof byHand = [];
  for (const h of byHand.sort((a, b) => (a.source < b.source ? -1 : 1))) {
    const last = grouped.at(-1);
    const n = last && last.license === h.license ? samePrefix(last.source, h.source) : 0;
    if (last && n >= minSamePrefix) Object.assign(last, { source: h.source.slice(0, n), count: last.count + 1 });
    else grouped.push({ ...h });
  }
  const byCount = (a: MaterialSource, b: MaterialSource) => b.count - a.count || (a.who < b.who ? -1 : 1);
  return [
    ...[...byJar].map(([key, { count, licenses }]): MaterialSource => {
      const who = names.get(key) ?? key;
      const license = [...licenses].join('、');
      const by = names.has(key) ? authors(key) : undefined;
      return { who: by ? `${who}，作者 ${by}` : who, count, license, care: careOf(license), mentioned: mentions(blurb, who) };
    }).sort(byCount),
    ...grouped.map((h): MaterialSource => ({ who: h.source.length > maxNameLength ? `${h.source.slice(0, maxNameLength)}…` : h.source, count: h.count, license: h.license, care: careOf(h.license), mentioned: null })).sort(byCount),
    ...atlases,
  ];
};

/** jar 里 mods.toml 写的作者；读不了（jar 不在本机、没写）是 undefined。macOS、Windows 自带的 tar 都解得了 zip */
export const modAuthors = (jarFile: string): string | undefined => {
  const r = tryRun(['tar', '-xOf', jarFile, 'META-INF/mods.toml']);
  return r.exitCode === 0 ? /^\s*authors\s*=\s*"([^"]+)"/m.exec(r.stdout)?.[1] : undefined;
};

export const materialLines = (sources: readonly MaterialSource[]): string[] =>
  sources.map((m) => `${m.who}（${m.count} 件，${m.license}）${m.care.length ? `：${m.care.join('、')}` : ''}${m.mentioned === false ? '。文案里没写到它' : ''}`);
