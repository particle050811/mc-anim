// NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC.
// 从 https://svs.gsfc.nasa.gov/4851/ 的赤道暗星图取线性光。源图不含 Hipparcos 亮星，星点在现场单独投影。
// 在仓库根目录运行，参数依次为 milkyway_2020_8k.exr 与目标 PNG。按 13 档对数编码，保住背光处的暗星。
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {crc32, deflateSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {DataUtils, HalfFloatType} from 'three';
import {EXRLoader} from 'three/addons/loaders/EXRLoader.js';

const [input,output]=process.argv.slice(2);
if(!input||!output)throw new Error('需要输入 EXR 和输出 PNG 两个路径');
const hash=b=>createHash('sha256').update(b).digest('hex');
const bytes=readFileSync(input);
assert.equal(hash(bytes),'361d1961647af073b3b3e4aea4fca85f15b3c9d915e0c8c4befb02520dadd10a');
const {width,height,data,flipY}=new EXRLoader().setDataType(HalfFloatType)
  .parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
assert.equal(width,8192);
assert.equal(height,4096);
assert.equal(flipY,false);
const toByte=Uint8Array.from({length:65536},(_,i)=>Math.round(255/13*Math.log2(1+4096*DataUtils.fromHalfFloat(i))));
function chunk(name, payload){
  const block=Buffer.allocUnsafe(payload.length+12);
  block.writeUInt32BE(payload.length);
  block.write(name,4,4,'ascii');
  payload.copy(block,8);
  block.writeUInt32BE(crc32(block.subarray(4,8+payload.length)),8+payload.length);
  return block;
}
// EXRLoader 交付的第一行是天南。PNG 第一行必须是天北。每一行对前一个像素做差分。
const stride=width*4,row=Buffer.allocUnsafe(stride),scan=Buffer.allocUnsafe((stride+1)*height);
const pixels=createHash('sha256');
for(let y=0;y<height;y++){
  const src=(height-1-y)*stride;
  for(let x=0;x<stride;x++)row[x]=x%4===3?255:toByte[data[src+x]];
  pixels.update(row);
  const dst=y*(stride+1);
  scan[dst]=1;
  for(let x=0;x<stride;x++)scan[dst+x+1]=row[x]-(x<4?0:row[x-4]);
}
assert.equal(pixels.digest('hex'),'5ba4c9956db2c314cf0e09b044fc59d173f513dfb1fb11172dece0f8f54bb4b7');
const info=Buffer.alloc(13);
info.writeUInt32BE(width,0);info.writeUInt32BE(height,4);
info[8]=8;info[9]=6;
const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',info),
  chunk('IDAT',deflateSync(scan,{level:6})),chunk('IEND',Buffer.alloc(0))]);
writeFileSync(output,png);
console.log(width,height,hash(png));
