import { describe, expect, it } from 'vitest';
import { parts, slot, limbTypes, detach, placed } from './装配.ts';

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
  it('在脱离界面之前全部入槽',()=>{
    expect(parts.every(p=>placed(p,detach)===1)).toBe(true);
  });
});
