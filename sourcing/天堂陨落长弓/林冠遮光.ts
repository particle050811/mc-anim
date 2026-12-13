// ./anim --work 天堂陨落长弓四界篇 probe sourcing/天堂陨落长弓/林冠遮光.ts <输出文件>
// 读林地第 0 级地表，贯穿空列不遮光。只保留高度数值，不带游戏贴图。
import path from 'node:path';
import { writeFileSync } from 'node:fs';

const root=process.env.ANIM_CODE_ROOT!,work=process.env.ANIM_WORK_ROOT!;
const {cutAt}=await import(path.join(work,'场/1-天陨/地壳.ts'));
const { PackBlockSource }=await import(path.join(root,'pipeline/世界/查询/源.ts'));
const { loadVoxelLib }=await import(path.join(root,'pipeline/世界/体素库.ts'));
const { versionDir }=await import(path.join(root,'pipeline/世界/版本.ts'));
const pack='天陨主世界';
const terrain=new PackBlockSource(versionDir(pack,'e15d5e2e9a50'),await loadVoxelLib(),pack);
const width=768,lower=[-798,-648],step=2;
const heights=Buffer.alloc(width*width);
for(let i=0;i<heights.length;i++){
  const x=lower[0]+i%width*step,z=lower[1]+Math.floor(i/width)*step;
  if(cutAt('earth',x,z,4.6))continue;
  const surface=terrain.列(7966+x,-5496+z)?.segment?.find((v:{state:string})=>v.state!=='minecraft:air');
  if(surface)heights[i]=Math.min(255,surface.topY+1);
}
writeFileSync(process.argv[2],JSON.stringify({width,lower,step,heights:heights.toString('base64')}));
