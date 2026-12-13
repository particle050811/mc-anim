import { describe, expect, it } from 'vitest';
import { parts, slot, limbTypes, detach, placed, cell, latch, installed } from './装配.ts';

describe('工具装配台的长弓格位',()=>{
  it('弦材保持七格，中心仅一颗催化剂，五对弓臂分别沿弧线旋转并镜像',()=>{
    const strings=parts.filter(part=>part.id==='S');
    expect(strings.map(p=>[p.x,p.y])).toEqual(Array.from({length:7},(_,i)=>[4,i+1]));
    expect(parts.filter(p=>p.id==='C')).toEqual([{id:'C',x:0,y:4}]);
    expect(parts).toHaveLength(18);
    expect(limbTypes).toHaveLength(5);
    for(let i=0;i<limbTypes.length;i++){
      const pair=parts.filter(p=>p.id===String(i));
      expect(pair).toHaveLength(2);
      const [a,b]=pair;
      expect(b.x).toBe(a.x);
      expect(a.y+b.y).toBe(8);
      expect(slot(a).angle).toBe(slot(b).angle);
      expect(slot(a).flip).toBe(-slot(b).flip);
    }
    expect(slot(parts.find(p=>p.id==='1')!).angle).toBeGreaterThan(1);
  });
  it('按入槽顺序累加组件，空格不占行，部件偏移不改变配方格位',()=>{
    expect(installed(.82)).toHaveLength(0);
    const rows=new Map<string,number>();
    for(let frame=45;frame<=171;frame++){
      const sec=frame/60;
      const present=parts.filter(p=>latch(p)<=sec);
      const list=installed(sec);
      expect(list.reduce((sum,line)=>sum+line.count,0)).toBe(present.length);
      for(const [i,line] of list.entries()){
        expect(line.count).toBe(present.filter(p=>p.id===line.id).length);
        expect(rows.get(line.id)??i).toBe(i);
        rows.set(line.id,i);
      }
    }
    expect(installed(139/60).map(l=>l.count)).toEqual([2,2,2,2,2,7,1]);
    for(const arm of parts.filter(p=>!['C','S'].includes(p.id))){
      const dx=slot(arm).x-cell(arm).x,dy=slot(arm).y-cell(arm).y;
      expect(Math.hypot(dx,dy)).toBeGreaterThan(.1);
      expect(Math.hypot(dx,dy)).toBeLessThan(3);
    }
  });
  it('在脱离界面之前全部入槽',()=>{
    expect(parts.every(p=>placed(p,detach)===1)).toBe(true);
  });
});
