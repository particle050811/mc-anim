import { expect,it } from 'vitest';
import { lerp } from '@engine/core/数学.ts';
import { bowAt } from '../无尽动图.ts';
import { bowMaskAt } from '../长弓.tsx';
import { flexAt,gripDepth,relicGeometry,stringPin,threadAt } from '../神弓.tsx';
import { releaseSec } from '../时间线.ts';
import type { LimbCell } from '../星银弓臂.ts';
import { classicCells,marrowCells,splitCells } from './像素弓臂.ts';

const original=()=>classicCells(bowAt(0),bowMaskAt(0));
const editions=[['原纹',original],['星髓',marrowCells],['断星',splitCells]] as const;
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

it.each(editions)('%s 的弓臂在掌心和弦头连通，真实方格只绘制外露台阶',(_,create)=>{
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

// 将弦心与两条边投到弓臂正面，合并它穿过实心格的区间。穿进第一个拐角后再从下一格露出就是漏光。
type AxisPoint={s:number;w:number};
function overlap(front:AxisPoint[][],a:AxisPoint,b:AxisPoint){
  const slope=(b.w-a.w)/(b.s-a.s);
  const distance=(p:AxisPoint)=>p.w-a.w-(p.s-a.s)*slope;
  const parts:[number,number][]=[];
  for(const face of front){
    let lo=Infinity,hi=-Infinity;
    for(let k=0;k<4;k++){
      const p=face[k],q=face[(k+1)%4],d=distance(p),e=distance(q);
      if(d*e>0)continue;
      const s=lerp(p.s,q.s,d===e?0:d/(d-e));
      lo=Math.min(lo,s);
      hi=Math.max(hi,s);
    }
    lo=Math.max(lo,a.s);hi=Math.min(hi,b.s);
    if(hi-lo>1e-7)parts.push([lo,hi]);
  }
  return parts;
}

it.each(editions)('%s 在空弦、蓄力和回弹中不从方梢的凹阶漏出短弦',(_,create)=>{
  const geo=relicGeometry(create());
  try{
    const pos=geo.getAttribute('position'),end=geo.getAttribute('tension'),normal=geo.getAttribute('normal');
    for(const k of [0,.46,1,flexAt(releaseSec+2/60,0),flexAt(releaseSec+3/60,0)]){
      for(const side of [-1,1]){
        const points=Array.from({length:pos.count},(_,i)=>{
          const x=lerp(pos.getX(i),end.getX(i),k),y=lerp(pos.getY(i),end.getY(i),k);
          return {s:(x+y)*Math.SQRT1_2*side,w:(y-x)*Math.SQRT1_2};
        });
        const front:AxisPoint[][]=[],rings:AxisPoint[][]=[];
        for(let i=0;i<points.length;){
          if(normal.getX(i)===0&&normal.getY(i)===0&&normal.getZ(i)===0){
            if(points[i].s>=-1e-7)rings.push(points.slice(i,i+8).sort((a,b)=>a.w-b.w));
            i+=8;
          }else{
            if(normal.getZ(i)===1&&points[i].s>.25)front.push(points.slice(i,i+4));
            i+=4;
          }
        }
        rings.sort((a,b)=>a[0].s-b[0].s);
        for(const edge of [0,.5,1]){
          const line=rings.map(r=>({s:r[0].s,w:lerp(r[0].w,r[7].w,edge)}));
          const covered=line.slice(1).flatMap((b,i)=>overlap(front,line[i],b)).sort(([a],[b])=>a-b);
          expect(covered.length).toBeGreaterThan(0);
          let endAt=covered[0][1];
          for(const [start,stop] of covered){
            if(start>endAt+1e-6)throw new Error('弦口二次露光 '+[side,k,edge,start,endAt].join(' '));
            endAt=Math.max(endAt,stop);
          }
          expect(endAt).toBeCloseTo(line.at(-1)!.s,6);
        }
      }
    }
  }finally{geo.dispose()}
});
