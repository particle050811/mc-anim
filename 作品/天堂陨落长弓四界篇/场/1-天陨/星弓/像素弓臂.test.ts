import { expect,it } from 'vitest';
import { bowAt,bowMaskAt } from '../长弓.tsx';
import { gripDepth,relicGeometry,stringPin,threadAt } from '../神弓.tsx';
import type { LimbCell } from '../星银弓臂.ts';
import { classicCells,marrowCells,splitCells } from './像素弓臂.ts';

const original=()=>classicCells(bowAt(0),bowMaskAt(0));
const offset=(s:number,w:number)=>64*Math.floor(32-64*(s+w)*Math.SQRT1_2)+Math.floor(32+64*(s-w)*Math.SQRT1_2);

it('原纹只去掉原图遮罩标出的弦，星点落在纯黑纹素内',()=>{
  const raw=bowAt(0),mask=bowMaskAt(0),body=original();
  expect(raw.w).toBe(16);
  const occupied=new Set<number>(),dark=new Set<number>(),silk=new Set<number>();
  for(let i=0;i<body.length;i++){
    const p=Math.floor(i/256)*16+Math.floor(i%64/4);
    const visible=raw.px[4*p+3]!==0&&mask.px[4*p]===0;
    if(mask.px[4*p])silk.add(p);
    if(visible!==!!body[i])throw new Error('原纹轮廓偏离原物品 '+p);
    if(!visible)continue;
    occupied.add(p);
    const rgb=(raw.px[4*p]<<16)|(raw.px[4*p+1]<<8)|raw.px[4*p+2];
    if(body[i]?.colour!==rgb)throw new Error('原纹色块偏离原物品 '+p);
    if(body[i]?.core)dark.add(p);
    if(!!body[i]?.core!==(rgb===0))throw new Error('星空超出暗芯 '+p);
  }
  expect([occupied.size,dark.size,silk.size]).toEqual([60,16,10]);
});

function connected(cells:(LimbCell|undefined)[]){
  const visited=new Set<number>(),queue=[offset(0,gripDepth)];
  while(queue.length){
    const i=queue.pop()!;
    if(visited.has(i)||!cells[i])continue;
    visited.add(i);
    queue.push(i-64,i+64);
    if(i%64)queue.push(i-1);
    if(i%64!==63)queue.push(i+1);
  }
  return visited.size;
}

it.each([['原纹',original],['星髓',marrowCells],['断星',splitCells]] as const)('%s 的弓臂在掌心和弦头连通，真实方格只绘制外露台阶',(_,create)=>{
  const cells=create();
  expect(cells).toHaveLength(64*64);
  expect(cells[offset(0,gripDepth)]).toBeDefined();
  expect(cells[offset(0,threadAt(0))]).toBeUndefined();
  for(const side of [-1,1]){
    const [s,w]=stringPin(side,0);
    expect(cells[offset(s,w)]).toBeDefined();
  }
  expect(connected(cells)).toBe(cells.filter(Boolean).length);
  const geo=relicGeometry(cells);
  try{
    const pos=geo.getAttribute('position'),normal=geo.getAttribute('normal'),mask=geo.getAttribute('core');
    let front=0,back=0;
    for(let i=0;i<pos.count;i++){
      const nz=normal.getZ(i);
      if(nz===1)front++;
      if(nz===-1)back++;
      if(!nz&&mask.getX(i)>0)throw new Error('星点漏到侧壁');
    }
    expect(front).toBe(cells.filter(Boolean).length*4);
    expect(back).toBe(front);
    for(const key of ['position','normal','tint','tension','core']){
      const attribute=geo.getAttribute(key);
      expect(attribute.count).toBe(pos.count);
      expect(attribute.array.every(Number.isFinite)).toBe(true);
    }
  }finally{geo.dispose()}
});
