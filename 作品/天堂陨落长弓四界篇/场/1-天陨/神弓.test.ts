import { expect, it } from 'vitest';
import { silverCells } from './星银弓臂.ts';
import { splitCells } from './星弓/像素弓臂.ts';
import { flexAt, gripDepth, relicGeometry, stringPin, threadAt } from './神弓.tsx';
import { releaseSec } from './时间线.ts';

// 物品对角轴变换到三维网格。空弦时，握点和两个弦头都应埋在实体轮廓里。
it('星银弓臂两端对称，弦头和握点落在实心格内',()=>{
  const cells=silverCells();
  const depth=(x:number,y:number)=>cells[64*y+x]?.depth??0;
  const sample=(s:number,w:number)=>depth(Math.floor(32+64*(s-w)*Math.SQRT1_2),Math.floor(32-64*(s+w)*Math.SQRT1_2));
  expect(sample(0,gripDepth)).toBeGreaterThan(0);
  expect(sample(0,threadAt(0))).toBe(0);
  for(const sign of [-1,1]){
    const [s,w]=stringPin(sign,0);
    expect(sample(s,w)).toBeGreaterThan(0);
  }
  const filled=cells.flatMap((cell,i)=>cell?[i]:[]);
  expect(new Set(filled.map(i=>cells[i]!.depth)).size).toBe(3);
  expect(filled.every(i=>cells[i]!.depth===depth(Math.floor(i/64),i%64))).toBe(true);
});

it.each([['断星',splitCells],['星银',silverCells]] as const)('%s 拉弦和离弦余振时，网格两端和弦心仍在角色动作使用的锚点上',(_,build)=>{
  const g=relicGeometry(build());
  try{
    const norm=g.getAttribute('normal'),start=g.getAttribute('position'),end=g.getAttribute('tension');
    const rings=new Map<number,number[]>();
    for(let i=0;i<norm.count;i++){
      if(norm.getX(i)||norm.getY(i)||norm.getZ(i))continue;
      const sign=Math.sign(g.getAttribute('tint').getX(i));
      if(!rings.has(sign))rings.set(sign,[]);
      rings.get(sign)!.push(i);
    }
    expect([...rings.keys()].sort()).toEqual([-1,0,1]);
    for(const k of [0,.25,.83,1,flexAt(releaseSec+2/60,0),flexAt(releaseSec+5/60,0)]){
      for(const [side,ids] of rings){
        let x=0,y=0;
        for(const i of ids){
          x+=start.getX(i)*(1-k)+end.getX(i)*k;
          y+=start.getY(i)*(1-k)+end.getY(i)*k;
        }
        const [s,w]=side?stringPin(side,k):[0,threadAt(k)];
        expect((x+y)*Math.SQRT1_2/ids.length).toBeCloseTo(s,6);
        expect((y-x)*Math.SQRT1_2/ids.length).toBeCloseTo(w,6);
      }
    }
  }finally{g.dispose()}
});
