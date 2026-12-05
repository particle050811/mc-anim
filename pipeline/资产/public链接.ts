// Remotion public 目录里的链接表：链接名 → 数据根里的目录。engine 按相对 public 的路径取数（terrain/…、solveCache/…），
// pipeline/渲/public目录.ts 照它建链接，pipeline/世界/node数据源.ts 照它在 Node 里把同样的路径换成盘上的文件；两边一份表。
import { terrainRoot, dataRoot, solveCacheDir, dataPath } from '../环境/配置.ts';
import { privateMusicDir } from './私有配乐.ts';

// 键是盘上的链接名（engine 按 terrain/、solveCache/、私有配乐/、loadPlan/、humanMotion/ 取），不是属性名，改名时别动。
// humanMotion：下载的真人动捕（各数据集原样，来源、许可见里面的 00-清单.md），核对-真人姿势 现取原文件。
// 原始数据不复制进仓库、不登记资产：几家许可不一（LaFAN1 禁改编、SFU 只许研究），留在数据根按路径引
export const publicLinks = (): Record<string, string> => ({
  terrain: terrainRoot(),
  solveCache: solveCacheDir(),
  私有配乐: privateMusicDir(dataRoot()),
  loadPlan: dataPath('cache', '加载计划'),
  humanMotion: dataPath('game', '缓存', '人体动作'),
});
