import { describe, expect, it } from 'vitest';
import { catalogue } from '../../场/1-天陨/材料.ts';
import { stringPart, parts, slot, limbTypes, detach, placed, cell, latch, installed, scrollAt, assemblyTime, assemblyStart, placementRate } from './装配.ts';

describe('工具装配台的长弓格位',()=>{
  it('弦材保持七格，中心仅一颗催化剂，五对弓臂分别沿弧线旋转并镜像',()=>{
    const strings=parts.filter(part=>stringPart(part.id));
    expect(strings.map(p=>[p.x,p.y])).toEqual(Array.from({length:7},(_,i)=>[4,i+1]));
    expect(parts.filter(p=>p.id==='C')).toEqual([{id:'C',x:0,y:4}]);
    expect(parts).toHaveLength(18);
    expect(new Set(parts.map(p=>p.id)).size).toBe(18);
    expect(limbTypes).toHaveLength(10);
    for(let i=0;i<5;i++){
      const pair=parts.filter(p=>p.id===String(i)||p.id===String([8,9,7,6,5][i]));
      expect(pair).toHaveLength(2);
      const [a,b]=pair;
      expect(b.x).toBe(a.x);
      expect(a.y+b.y).toBe(8);
      expect(slot(a).angle).toBe(slot(b).angle);
      expect(slot(a).flip).toBe(-slot(b).flip);
    }
    expect(slot(parts.find(p=>p.id==='1')!).angle).toBeGreaterThan(1);
  });
  it('十臂以原来的 1.5 倍速入槽，七弦在第 133 帧同批亮起，催化剂压轴',()=>{
    expect(placementRate).toBe(1.5);
    const arrivalFrames=new Map<string,number>();
    for(const p of parts)arrivalFrames.set(p.id,Math.round(latch(p)*60));
    expect(Array.from('1908273645',id=>arrivalFrames.get(id))).toEqual([53,61,69,77,85,93,101,109,117,125]);
    expect(Array.from('abcdefg',id=>arrivalFrames.get(id))).toEqual(Array(7).fill(133));
    expect(arrivalFrames.get('C')).toBe(141);
    expect(new Set(arrivalFrames.values()).size).toBe(12);
    const cords=parts.filter(p=>stringPart(p.id));
    for(let frame=125;frame<=141;frame++){
      const sec=frame/60, progress=cords.map(p=>placed(p,sec));
      expect(new Set(progress).size).toBe(1);
      if(frame<133)expect(progress[0]).toBe(0);
      else if(frame<136)expect(progress[0]).toBeGreaterThan(0);
      else expect(progress[0]).toBe(1);
      const lines=installed(sec).filter(row=>stringPart(row.id));
      expect(lines.map(row=>row.count)).toEqual(frame<133?[]:[7]);
      if(frame>=133)expect(lines[0].traits[0].text).toBe('无所不能 I');
    }
    for(const [frame,count] of [[52,0],[53,1],[120,9],[125,10],[132,10],[133,17],[140,17],[141,18]] as const){
      expect(installed(frame/60).reduce((sum,row)=>sum+row.count,0)).toBe(count);
    }
  });
  it('按入槽顺序累加组件，空格不占行，部件偏移不改变配方格位',()=>{
    expect(installed(.82)).toHaveLength(0);
    const rows=new Map<string,number>();
    for(let frame=45;frame<detach*60;frame++){
      const sec=frame/60;
      const present=parts.filter(p=>latch(p)<=sec);
      const list=installed(sec);
      expect(list.reduce((sum,line)=>sum+line.count,0)).toBe(present.length);
      for(const [i,line] of list.entries()){
        expect(line.count).toBe(present.filter(p=>catalogue[p.id].material===line.material).length);
        expect(rows.get(line.id)??i).toBe(i);
        rows.set(line.id,i);
      }
    }
    for(const frame of [101,109,117,125,133,141]){
      expect(scrollAt(frame/60)).toBeCloseTo((frame-101)/8,7);
    }
    expect(installed(141/60).map(l=>l.count)).toEqual([...Array(10).fill(1),7,1]);
    for(const arm of parts.filter(p=>p.id!=='C'&&!stringPart(p.id))){
      const dx=slot(arm).x-cell(arm).x,dy=slot(arm).y-cell(arm).y;
      expect(Math.hypot(dx,dy)).toBeGreaterThan(.1);
      expect(Math.hypot(dx,dy)).toBeLessThan(3);
    }
  });
  it('完整配方停留到离台，聚合的贴图时钟接到第 330 帧星空',()=>{
    expect(Math.ceil(detach*60)).toBe(188);
    expect(parts.every(p=>placed(p,144/60)===1)).toBe(true);
    expect(assemblyTime(detach)).toBeCloseTo(assemblyStart,8);
    expect(assemblyTime(188/60)-assemblyTime(187/60)).toBeCloseTo(1/60,8);
    expect(assemblyTime(330/60)).toBeCloseTo(5.25,8);
  });
});
