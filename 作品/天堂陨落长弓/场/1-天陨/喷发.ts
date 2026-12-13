// 斜喷柱、翻起的岩板和焰星共享同一批断面格心。地表采样中没有实体的方位留空。
// 下界的熔岩和天堂的云层分别在岩层下方，受冲击的时刻和出射方向各自计算。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, mulberry32 } from '@engine/core/数学.ts';
import { scars, cutTime, ejectaSites, type Scar } from './地壳.ts';
import { surface, type Realm } from './地形.ts';
import { rainSites } from './雨点.ts';

export type Vent = {
  base: V3; at: number; axis: V3; width: number; life: number;
  phase: number; kind: 'block' | 'melt' | 'mist'; close: boolean;
};

const stored = new Map<Realm, Vent[]>();
export function vents(realm: Realm): readonly Vent[] {
  const previous = stored.get(realm);
  if (previous) return previous;
  const seed = { nether: 775, end: 947, sky: 259, earth: 147 }[realm];
  const output: Vent[] = [];
  const floor = surface(realm);
  const lava = realm === 'nether' ? rainSites(realm).filter(([,y])=>!Number.isInteger(y)) : [];
  const used = new Set<number>();
  const sea = realm === 'sky', cave = realm === 'nether', outer = realm === 'end';
  const nearKey = (x:number,z:number) => x*8192 + z;
  const emission = (site: Scar, index: number) => {
    const random = mulberry32(seed + index*127);
    const rocks = ejectaSites(realm,site);
    const turn = random()*Math.PI*2;
    const add = (points: V3[], r:number, angle:number, scale:number, kind:Vent['kind']) => {
      const x = site.x + r*Math.cos(angle), z = site.z + r*Math.sin(angle);
      let min = Math.max(1.3,r*.47)**2;
      let point: V3 | undefined;
      for (const p of points) {
        const distance = (p[0]-x)**2+(p[2]-z)**2;
        if (distance>=min || used.has(nearKey(p[0],p[2]))) continue;
        point=p;
        min=distance;
      }
      if (!point) return;
      const [px,py,pz] = point;
      const at = cutTime(realm,px,pz);
      if (!Number.isFinite(at) || at < site.at) return;
      used.add(nearKey(px,pz));
      const a = Math.atan2(pz-site.z,px-site.x) + (random()-.5)*.51;
      const close = r < 7;
      const melt = kind==='melt';
      const skew = melt ? .31 : outer ? 1.08 : cave ? .48 : sea ? .74 : .72;
      const width = scale*(.75+.45*random());
      const reach = width*(1.6+2.1*random())*skew;
      const height = close ? width*(3+2.9*random()) : melt ? 32+random()*28 :
        Math.min(cave?42:240, width*(2.1+2.5*random())*(outer?.7:sea?1.38:1));
      const life = close ? .54+.25*random() : clamp(.8+width*.026+.4*random(),.9,1.92);
      output.push({
        base:point,at,axis:[Math.cos(a)*reach,height,Math.sin(a)*reach],
        width,life,kind,phase:random(),close,
      });
      if (sea && width>8 && random()>.47) {
        // 岛体下半先散落，冲入云顶再卷出一股返流，云顶距柱脚七十格。
        output.push({base:[px,-72,pz],at:at+.38+py*.002,
          axis:[Math.cos(a)*reach*.45,51+42*random(),Math.sin(a)*reach*.45],
          width:width*1.4,life:1.3,phase:random(),kind:'mist',close:false});
      }
    };
    if (index===0) {
      // 保留近机位正中的通道，两侧有一前一后掠过的岩块。
      const bearing = { nether:.71, end:-1.53, sky:2.57, earth:-.58 }[realm];
      for (const [i,offset] of [-1.16,1.4,2.29,3.95,-.83,.93].entries())
        add(floor,1.6+i*.72,bearing+offset,.84+random()*.43,'block');
      for (let i=0;i<7;i++) add(rocks,10+random()*19,turn+i*2.4,2.25+random()*2.25,'block');
      if (cave) for (let i=0;i<9;i++) add(lava,24+random()*84,turn+i*2.4,4+random()*3.4,'melt');
    }
    // 先崩开一侧，再将更厚的岩脊抬起。每个扇区是一对疏密不同的喷口，不连成完整光环。
    const lobes = index===0 ? 7 : 4;
    for (let i=0;i<lobes;i++) {
      const a = turn + (i+random()*.74)*Math.PI*2/lobes;
      const scale = site.r*(index===0?.086:.073)*(.74+.5*random());
      add(rocks,site.r*(.18+.29*random()),a,scale*.86,'block');
      add(rocks,site.r*(.53+.27*random()),a+.12,scale,'block');
    }
  };
  scars(realm).forEach(emission);
  stored.set(realm,output);
  return output;
}
