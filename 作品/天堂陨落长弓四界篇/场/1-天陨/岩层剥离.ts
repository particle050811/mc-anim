// 起飞点取自落区实测的格顶。每个扇区各找一段贴近破裂面的岩脊，
// 上层以一整块岩板翻起，下面较重的岩层和自由碎屑随后分离。
import { mulberry32 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { Realm } from './地形包.ts';
import { cutTime, ejectaSites, scars } from './地壳.ts';

type Ridge = { point: V3; at: number; yaw: number; width: number; lift: number; sweep: number; seed: number };
const records=new Map<Realm,Ridge[]>();
export function faultRidges(realm:Realm){
  const old=records.get(realm);
  if(old)return old;
  const all:Ridge[]=[];
  for(const [n,s] of scars(realm).entries()){
    const rock=ejectaSites(realm,s);
    const end=realm==='end', cave=realm==='nether';
    const random=mulberry32(62457+n*431+Math.floor(s.survey*341));
    const count=n===0?(end?31:cave?17:26):(end?10:cave?5:6);
    const span=n===0?(end?10:cave?4:7):(end?7:4);
    const used:V3[]=[];
    const phase=random()*Math.PI*2;
    for(let k=0;k<count;k++){
      const angle=phase+2*Math.PI*(k+random()*.8)/count;
      const radius=s.r*(k%3===0?.21+random()*.24:.56+.31*random());
      const x=s.x+radius*Math.cos(angle),z=s.z+radius*Math.sin(angle);
      let closest:V3 | undefined, best=s.r*s.r*.086;
      for(const pos of rock){
        const dist=(pos[0]-x)**2+(pos[2]-z)**2;
        if(dist>=best||used.some(b=>(pos[0]-b[0])**2+(pos[2]-b[2])**2<(2*span)**2))continue;
        closest=pos;
        best=dist;
      }
      if(!closest)continue;
      const at=cutTime(realm,closest[0],closest[2]);
      if(!Number.isFinite(at)||at<s.at-.000001)continue;
      used.push(closest);
      const width=Math.max(2,Math.round(span*(.56+.75*random())));
      const yaw=Math.atan2(closest[2]-s.z,closest[0]-s.x)+.23*(random()-.5);
      const lift=(end?129:cave?33:80)*(.59+.87*random());
      const sweep=(end?107:cave?49:93)*(.63+.88*random());
      all.push({point:closest,at,yaw,width,lift,sweep,seed:Math.floor(random()*2**30)});
    }
  }
  records.set(realm,all);
  return all;
}
