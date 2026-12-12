// 段.ts 只读包名，地形加载计划依赖 three，单独从地形.ts 引。
export type Realm = 'nether' | 'end' | 'sky' | 'earth';

const packs: Record<Realm, string> = {
  nether: '天陨下界',
  end: '天陨末地',
  sky: '天陨天堂',
  earth: '天陨主世界',
};

export const terrainIds = (realm: Realm): [string] => [packs[realm]];
