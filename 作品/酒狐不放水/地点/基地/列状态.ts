// 列出基地用到的全部方块状态，写进 sourcing/方块状态/酒狐不放水-基地.txt（配方「方块附加-酒狐不放水」照它导方块表）。改了基地就重跑：
// node --import ./pipeline/环境/别名注册.ts 作品/酒狐不放水/地点/基地/列状态.ts
import fs from 'node:fs';
import { buildBase } from './基地.ts';

export const stateListPath = new URL('../../../../sourcing/方块状态/酒狐不放水-基地.txt', import.meta.url);
export const stateList = () => `# 酒狐不放水 的基地用到的方块状态，由 作品/酒狐不放水/地点/基地/列状态.ts 生成，别手改\n${buildBase().grid.usedStates().join('\n')}\n`;

if (import.meta.main) {
  fs.writeFileSync(stateListPath, stateList());
  console.log(`写好 ${stateListPath.pathname.split('/').pop()}`);
}
