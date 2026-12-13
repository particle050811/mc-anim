// ./anim --work 天堂陨落长弓 probe <本文件> <输出目录>
// 从末地地形包 L0 的每根实体石柱取落地覆盖率。高空看不清单格，低空由同一包的立体网格接手。
import fs from 'node:fs';
import path from 'node:path';
import type { PackageInfo } from '../../engine/voxel/区段包.ts';

const root=process.env.ANIM_CODE_ROOT!;
const out=process.argv[2];
if(!out)throw new Error('给出岛影.ts 的输出目录');
const { readTerrainTable, versionDir }=await import(path.join(root,'pipeline/世界/版本.ts'));
const { loadVoxelLib }=await import(path.join(root,'pipeline/世界/体素库.ts'));
const { walkSections }=await import(path.join(root,'pipeline/世界/烘焙/读区段.ts'));
const pack='天陨末地', version=readTerrainTable().pack[pack].version;
const dir=versionDir(pack,version);
const info:PackageInfo=JSON.parse(fs.readFileSync(path.join(dir,'包.json'),'utf8'));
if(info.origin.some(v=>v!==0))throw new Error('末地原点改变，复核环心和落点');
const {nx,ny,cell,x0,y0}=info.coarseHeight;
const step=8, width=nx*cell/step, height=ny*cell/step;
const columns=new Uint8Array(width*height);
const lib=await loadVoxelLib();
const { sectionCells: side, paddedSectionCols: stride }=lib.sections;
for(const section of walkSections(lib,dir)){
  const {L,i,j}=section.id;
  if(L!==0)continue;
  const data=section.取();
  let start=0;
  for(let col=0;col<data.runCounts.length;col++){
    const x=col%stride-1,y=Math.floor(col/stride)-1;
    const end=start+data.runCounts[col];
    if(x>=0&&y>=0&&x<side&&y<side){
      for(let r=start;r<end;r++){
        const material=info.state[data.palette[2*data.paletteIndex[r]]];
        if(material!=='minecraft:end_stone' && material!=='quark:myalite')continue;
        const u=Math.floor((i*side+x-x0)/step),v=Math.floor((j*side+y-y0)/step);
        if(u<0||v<0||u>=width||v>=height)throw new Error('末地石列超出包范围');
        columns[u+v*width]++;
        break;
      }
    }
    start=end;
  }
}

const covered=Uint8Array.from(columns,n=>n===0?0:Math.max(1,Math.round(n*7/(step*step))));
const encoded:number[]=[];
for(let k=0;k<covered.length;){
  const weight=covered[k];
  let n=1;
  while(n<32 && covered[k+n]===weight)n++;
  encoded.push(((n-1)<<3)|weight);
  k+=n;
}
const b64=Buffer.from(encoded).toString('base64').match(/.{1,128}/g)!.map(s=>"  '"+s+"'").join(" +\n");
const code=`// 天陨末地 ${version} 的 L0 地表投影。以实际区段坐标 (x,−z) 遍历每个 ${step}×${step} 格，
// 实际含末地石或紫石的列数分八档记录，低三位为覆盖率。首帧同步取样。
import { base64Bytes } from '@engine/core/base64.ts';

export const endCoast = { x: ${x0}, y: ${y0}, width: ${width}, height: ${height}, step: ${step} };
const footprint=base64Bytes(
${b64},
);

export function islandCoverage(){
  const bytes=new Uint8Array(endCoast.width*endCoast.height);
  let i=0;
  for(const code of footprint){
    const n=(code>>3)+1;
    bytes.fill(Math.round((code&7)*255/7),i,i+n);
    i+=n;
  }
  if(i!==bytes.length)throw new Error('末地岛岸数据缺失');
  return bytes;
}
`;
fs.writeFileSync(path.join(out,'岛影.ts'),code);
