// 用正式指纹图检查实际段入口，防止物品贴图的导入重新把三维弓弦带进锻造镜头。
import path from 'node:path';
import { expect, it } from 'vitest';
import { runEachWork, workRoot } from '../环境/作品.ts';
import { buildMerkleGraph } from './默克尔.ts';

it('四界篇改流彩弓弦只影响展示与片尾，改催化剂仍影响锻造', async () => {
  await runEachWork(['天堂陨落长弓四界篇'], async () => {
    const entries = ['1-无尽锻造', '1-星之魔女', '1-日照余音']
      .map((segment) => path.join(workRoot(), '段', segment, '画面.tsx'));
    const graph = await buildMerkleGraph(entries);
    const [forge, display, ending] = entries.map((entry) => graph.取([entry]).detail);
    for (const detail of [forge, display, ending]) {
      expect(detail.asset).toHaveProperty('贴图/天陨/无尽催化剂');
      const rendered = detail !== forge;
      expect(Object.keys(detail.modules).some((p) => p.endsWith('/场/1-天陨/神弓.tsx'))).toBe(rendered);
      expect('贴图/天陨/待机遮罩' in detail.asset).toBe(rendered);
      expect('贴图/天陨/无尽块' in detail.asset).toBe(!rendered);
    }
  });
});
