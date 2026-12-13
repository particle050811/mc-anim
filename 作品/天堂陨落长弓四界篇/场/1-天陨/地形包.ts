// 段.ts 只读包名，地形加载计划依赖 three，单独从地形.ts 引。
export type Realm = 'nether' | 'end' | 'sky' | 'earth';

export type PackedRealm=Exclude<Realm,'sky'>;
const packs: Record<PackedRealm, string> = {
  nether: '天陨下界',
  end: '天陨末地',
  earth: '天陨主世界',
};

// 穿云俯视能越过冲击区的边缘，取同一存档中更广的一片。两包原点相同。
export const flightPack='主世界-116-存档';

export const terrainIds = (realm: PackedRealm): [string] => [packs[realm]];
