// 这一版用了谁的东西：模组按 jar 合并、许可取资产类别对应的那部分、带上作者，手工登记的按出处合并只列要留心的，原版不列，几家拼的图集单列；文案里没写到的模组标出来。
import { describe, expect, it } from 'vitest';
import type { AssetEntry } from '../资产/资产表.ts';
import { materialLines, materialSources } from './素材来源.ts';

const sha = (c: string) => c.repeat(64);
const jars = [
  { id: 'client-1.20.1', displayName: '原版', sha256: sha('0'), license: { 资源: 'LicenseRef-Minecraft-EULA' } },
  { id: 'biomancy', displayName: '血肉重铸 2 Biomancy 2', sha256: sha('b'), license: { 代码: 'MIT', 资源: 'CC-BY-NC-4.0' } },
  { id: 'blade', displayName: '拔刀剑 SlashBlade', sha256: sha('c'), license: { 代码: 'MIT', 资源: 'MIT', 声音: 'CC-BY-SA-4.0' } },
  { id: 'unknown', displayName: '某模组', sha256: sha('d'), license: { 资源: 'LicenseRef-待核-作者没写' } },
];
const entry = (id: string, source: string, license: string): [string, AssetEntry] => [id, { id, category: id.split('/')[0]!, source, license, visibility: '提取', 表: 'x.toml', side: '作品' }];
const from = (c: string) => `提取:配方@${c.repeat(12)}`;
const registry = new Map([
  entry('贴图/石头', from('0'), 'LicenseRef-Minecraft-EULA'),
  entry('贴图/血肉', from('b'), 'CC-BY-NC-4.0'),
  entry('音效/血肉', from('b'), 'CC-BY-NC-4.0'),
  entry('贴图/图集', `${from('0')}+${'b'.repeat(12)}`, 'LicenseRef-Minecraft-EULA AND CC-BY-NC-4.0'),
  entry('音效/刀', from('c'), 'CC-BY-SA-4.0'),
  entry('贴图/刀', from('c'), 'MIT'),
  entry('贴图/没核', from('d'), 'LicenseRef-待定'),
  entry('音效/旧版原版索引', from('e'), 'LicenseRef-Minecraft-EULA'),
  entry('贴图/共用图集', `${from('b')}+${'c'.repeat(12)}+${'0'.repeat(12)}`, 'CC-BY-NC-4.0 AND MIT'),
  entry('贴图/花', '手工:泰坦模组 官方仓 a/b textures/flower.png', 'LicenseRef-All-Rights-Reserved'),
  entry('贴图/果', '手工:泰坦模组 官方仓 a/b textures/fruit.png', 'LicenseRef-All-Rights-Reserved'),
  entry('贴图/自己画的', '手工:自己画的', 'MIT'),
]);

describe('用了谁的东西', () => {
  it('按模组、出处合并；原版和不用留心的手工登记不列；没写到的模组标出来', () => {
    const sources = materialSources([...registry.keys(), '贴图/花', '没登记/x'], registry, jars, '# 简介\n用到：血肉重铸 2（作者）\n', (id) => (id === 'blade' ? 'flammpfeil, Mincreator' : undefined));
    expect(sources.map((s) => [s.who, s.count, s.care, s.mentioned])).toEqual([
      ['血肉重铸 2 Biomancy 2', 3, ['不能商用', '要署名'], true],
      ['拔刀剑 SlashBlade，作者 flammpfeil, Mincreator', 2, ['要署名'], false],
      ['某模组', 1, ['许可没核清'], false],
      ['泰坦模组 官方仓 a/b textures/f', 2, ['保留所有权利，没拿到授权'], null],
      ['贴图/共用图集，由 血肉重铸 2 Biomancy 2、拔刀剑 SlashBlade 拼成', 1, ['画面里拍到哪家的就写哪家'], null],
    ]);
    expect(materialLines(sources)).toEqual([
      '血肉重铸 2 Biomancy 2（3 件，CC-BY-NC-4.0）：不能商用、要署名',
      '拔刀剑 SlashBlade，作者 flammpfeil, Mincreator（2 件，MIT、CC-BY-SA-4.0）：要署名。文案里没写到它',
      '某模组（1 件，许可待核）：许可没核清。文案里没写到它',
      '泰坦模组 官方仓 a/b textures/f（2 件，LicenseRef-All-Rights-Reserved）：保留所有权利，没拿到授权',
      '贴图/共用图集，由 血肉重铸 2 Biomancy 2、拔刀剑 SlashBlade 拼成（1 件，CC-BY-NC-4.0 AND MIT）：画面里拍到哪家的就写哪家',
    ]);
  });

  it('只用了原版就什么都不列；英文名写在文案里也算写到', () => {
    expect(materialSources(['贴图/石头'], registry, jars, '')).toEqual([]);
    expect(materialSources(['贴图/刀'], registry, jars, 'uses SLASHBLADE')[0]!.mentioned).toBe(true);
  });
});
