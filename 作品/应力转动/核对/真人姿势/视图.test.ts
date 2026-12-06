import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { mocapHuman, mocapPose, setMocapReader } from './动捕.ts';
import { blockyPoses } from './方块风.ts';
import { filmPoses } from './现状.ts';
import { MOCAP_SETS, mocapSetOf, type MocapRef } from './类型.ts';
import { views } from './视图.ts';

// 真人动捕在数据根 game/缓存/人体动作/（不进仓库），没下载的机器上跳过要读它的几条。数据根同 pipeline/环境/配置.ts：ANIM_DATA，
// 不设就是主检出旁边的 mc-anim-data；渲染层的测试不许引 pipeline，这里从测试文件往上一层层找（worktree 也找得到）
const ancestors = (dir: string): string[] => (path.dirname(dir) === dir ? [dir] : [dir, ...ancestors(path.dirname(dir))]);
const motionDir = [process.env.ANIM_DATA, ...ancestors(import.meta.dirname).map((d) => path.join(d, 'mc-anim-data'))]
  .filter((root): root is string => !!root)
  .map((root) => path.join(root, 'game', '缓存', '人体动作'))
  .find((dir) => fs.existsSync(path.join(dir, '00-清单.md')));
setMocapReader((rel) => {
  const file = motionDir && path.join(motionDir, rel.replace(/^humanMotion\//, ''));
  return file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
});
// 单测的样本帧只用许可允许进仓库的数据集（MOCAP_SETS 的 repo）
const inRepo = (ref: MocapRef) => MOCAP_SETS[mocapSetOf(ref)].repo;

describe('核对-真人姿势 的视图表', () => {
  it('视图里引的现状、方块风都登记了，真人帧的数据集都认得', () => {
    for (const v of views)
      for (const a of v.actors) {
        if ('film' in a) expect(filmPoses[a.film], `${v.name}：现状.ts 里没有「${a.film}」`).toBeDefined();
        else if ('blocky' in a) expect(blockyPoses[a.blocky], `${v.name}：方块风.ts 里没有「${a.blocky}」`).toBeDefined();
        else expect(() => mocapSetOf(a.mocap), v.name).not.toThrow();
      }
  });

  it('现状、方块风登记的都能算出姿势', () => {
    for (const [k, e] of [...Object.entries(filmPoses), ...Object.entries(blockyPoses)]) {
      const p = e.get().pose;
      expect(Number.isFinite(p.pitch) && Number.isFinite(p.legR) && Number.isFinite(p.armR), k).toBe(true);
    }
  });
});

describe.skipIf(!motionDir)('核对-真人姿势 读真人动捕（数据根里有才跑）', () => {
  it('视图里能进仓库的真人帧都取得到，换算出来的数都是有限的', () => {
    for (const v of views)
      for (const a of v.actors)
        if ('mocap' in a && inRepo(a.mocap)) {
          expect(() => mocapHuman(a.mocap), v.name).not.toThrow();
          for (const [k, x] of Object.entries(mocapPose(a.mocap).pose)) if (typeof x === 'number') expect(Number.isFinite(x), `${v.name} ${k}`).toBe(true);
        }
  });

  it('CMU 扣掉站直的后仰：纵跳前站着躯干只往前倾一点；蹲着 ground 1、腾空 ground 0；拉满弓躯干直', () => {
    const stand = mocapPose({ clip: 'CMU/16_01', frame: 20 }).pose;
    expect(stand.pitch).toBeLessThan(0);
    expect(stand.pitch).toBeGreaterThan(-15);
    expect(mocapPose({ clip: 'CMU/16_01', frame: 100 }).pose.ground).toBe(1);
    expect(mocapPose({ clip: 'CMU/16_01', frame: 152 }).pose.ground).toBe(0);
    expect(Math.abs(mocapPose({ clip: 'CMU/79_86', frame: 432 }).pose.pitch)).toBeLessThan(10);
  });
});
