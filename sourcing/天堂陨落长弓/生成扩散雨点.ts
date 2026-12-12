// ./anim --work 天堂陨落长弓 probe <本脚本> [输出目录]
// 生成额外的远景格顶坐标。箭的命中时间和切除状态在密雨.tsx 里按地壳共用的时钟计算。
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// 共享段开始
// 每次重建时只记录真实地表高度和跳过的候选数。落点在场景局部 three 坐标里，以地形包 L0 格顶中心为准。
import { mulberry32 } from '@engine/core/数学.ts';
import { base64Bytes } from '@engine/core/base64.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { Realm } from './地形包.ts';

const limits = {
  nether: [-378, 567, -620, 568, 70731, 7400],
  end: [-1642, 1680, -1070, 1225, 35821, 7500],
  sky: [-485, 283, -345, 424, 22499, 7800],
  earth: [-788, 732, -638, 875, 93371, 13600],
} as const;

function* samples(realm: Realm): Generator<[number,number]> {
  const [left,right,back,front,seed] = limits[realm];
  const rng = mulberry32(seed);
  for (;;) {
    const bias = rng();
    const radius = realm === 'end' ? 900 : realm === 'earth' ? 427 : 246;
    const extent = bias < .25 ? radius : Infinity;
    const between = (a:number,b:number) => a + Math.floor((b-a+1) * rng());
    const x = between(Math.max(left,-extent),Math.min(right,extent));
    const z = between(Math.max(back,-extent),Math.min(front,extent));
    if (x*x + z*z < (realm === 'end' ? 186 : 139)**2) continue;
    yield [x,z];
  }
}
// 共享段结束

const root = process.env.ANIM_CODE_ROOT!;
const work = process.env.ANIM_WORK_ROOT!;
const output = process.argv[2] ?? import.meta.dirname;
const { PackBlockSource } = await import(path.join(root,'pipeline/世界/查询/源.ts'));
const { loadVoxelLib } = await import(path.join(root,'pipeline/世界/体素库.ts'));
const { readTerrainTable, versionDir } = await import(path.join(root,'pipeline/世界/版本.ts'));
const { rainSites } = await import(path.join(work,'场/1-天陨/雨点.ts'));
const { endRainSites } = await import(path.join(work,'场/1-天陨/末地远雨点.ts'));
const table = readTerrainTable().pack;
const lib = await loadVoxelLib();
const places = {
  nether: ['天陨下界',898,50,-300],
  end: ['天陨末地',1268,59,190],
  sky: ['天陨天堂',364,169,224],
  earth: ['天陨主世界',7966,110,-5496],
} as const;
const piece = (key:string) => readFileSync(import.meta.filename,'utf8').replaceAll('\r\n','\n')
  .split('// '+key+'开始\n')[1]!.split('// '+key+'结束')[0]!;
let source = piece('共享段') + '\nconst heights: Record<Realm,string> = {\n';
type Column = { state: string | null; bottom:number; topY:number };
for (const realm of Object.keys(places) as Realm[]) {
  const [pack,cx,cy,cz] = places[realm];
  const version = table[pack].version;
  const w = new PackBlockSource(versionDir(pack,version),lib,pack);
  const old: V3[] = [...rainSites(realm),...(realm === 'end' ? endRainSites() : [])];
  const seen = new Set(old.map(([x,,z]) => x*8192+z));
  const bytes:number[] = [], quadrants = [0,0,0,0], far = [0,0,0,0];
  let count = 0, skipped = 0, attempts = 0, lava = 0;
  for (const [x,z] of samples(realm)) {
    if (++attempts > 350000) throw new Error('地形包有效落点不足 '+realm);
    const key=x*8192+z;
    skipped++;
    if (seen.has(key)) continue;
    const c:Column[] = w.列(cx+x,cz+z)?.segment ?? [];
    let ceiling=0;
    let floor = c.find(b=>b.state && b.state!=='minecraft:air');
    if (realm==='nether') {
      const air = c.find(b=>b.state==='minecraft:air' && b.topY>=68 && b.bottom<=66 && b.topY-b.bottom>=22);
      if (!air) continue;
      floor = c.find(b=>b.topY===air.bottom-1);
      if (!floor?.state || !/^minecraft:(netherrack|blackstone|basalt|smooth_basalt|soul_sand|soul_soil|nether_gold_ore|nether_quartz_ore|magma_block|lava\[level=0\])$/.test(floor.state)) continue;
      ceiling = air.topY-air.bottom+1;
    } else if (!floor?.state || (realm==='end' ? floor.state!=='minecraft:end_stone' :
        !/^minecraft:(grass_block\[snowy=false\]|stone|dirt|gravel|andesite|granite|diorite|sand|sandstone|snow_block|calcite)$/.test(floor.state))) continue;
    const y = floor.topY+1-cy;
    const molten = floor.state.startsWith('minecraft:lava');
    if (y < -72 || y>55 || (realm==='sky' && y< -52)) continue;
    if (molten) lava++;
    skipped--;
    while(skipped>0){ const n=Math.min(128,skipped); bytes.push(127+n);skipped-=n; }
    bytes.push(y+72);
    if (realm==='nether') bytes.push(ceiling+(molten?128:0));
    seen.add(key);
    quadrants[(x<0?1:0)+(z<0?2:0)]++;
    if (x< -600) far[0]++;
    if (x>600) far[1]++;
    if (z< -600) far[2]++;
    if (z>600) far[3]++;
    if (++count === limits[realm][5]) break;
  }
  const encoded = Buffer.from(bytes).toString('base64').match(/.{1,180}/g)!.map(s=>"    '"+s+"'").join(' +\n');
  source += '  // '+pack+' '+version+'\n  '+realm+':\n'+encoded+',\n';
  console.log(realm,version,{count,attempts,quadrants,far,lava,bytes:bytes.length});
}
writeFileSync(path.join(output,'扩散雨点.ts'),source+'};\n'+piece('解码段'));

// 生成文件把上面写出的落点表放在解码段之前。
declare const heights: Record<Realm,string>;

// 解码段开始
export type OuterSite = [...V3, number];
const cache = new Map<Realm,OuterSite[]>();
/** 前三项是相对柱脚的落点，第四项是下界格顶以上的实际净空，其余维度为 0。 */
export function outerSites(realm:Realm): OuterSite[] {
  const prev=cache.get(realm);
  if(prev) return prev;
  const list:OuterSite[]=[];
  const bytes=base64Bytes(heights[realm]), stream=samples(realm);
  for(let i=0;i<bytes.length;i++){
    const code=bytes[i]!;
    if(code>=128){for(let j=127;j<code;j++)stream.next(); continue;}
    const [x,z]=stream.next().value;
    const air=realm==='nether'?bytes[++i]!:0;
    list.push([x,code-72-(air>=128?7/64:0),z,air&127]);
  }
  if(list.length!==limits[realm][5]) throw new Error('外围地表采样条目缺失 '+realm);
  cache.set(realm,list);
  return list;
}
// 解码段结束
