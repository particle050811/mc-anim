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
  it('十臂每八帧一节，七弦用三倍速逐根入槽，末弦八帧后放催化剂',()=>{
    expect(placementRate).toBe(1.5);
    // 用屏幕上的行列验证绕行方向，独立于物品编号和右侧组件表。
    expect([...parts].sort((a,b)=>latch(a)-latch(b)).map(p=>[p.y+1,p.x+1])).toEqual([
      [1,5],[1,4],[2,3],[3,2],[4,1],[6,1],[7,2],[8,3],[9,4],[9,5],
      [8,5],[7,5],[6,5],[5,5],[4,5],[3,5],[2,5],[5,1],
    ]);
    const arm=parts.find(p=>p.id==='1')!;
    const cords=parts.filter(p=>stringPart(p.id)).reverse();
    const catalyst=parts.find(p=>p.id==='C')!;
    const arrivals=new Map(parts.map(p=>[p.id,latch(p)*60]));
    expect(Array.from('1023456789',id=>Math.round(arrivals.get(id)!))).toEqual([53,61,69,77,85,93,101,109,117,125]);
    expect(cords.map(p=>p.id).join('')).toBe('gfedcba');
    for(const [i,cord] of cords.entries()){
      expect(latch(cord)*60).toBeCloseTo(133+i*8/3,10);
      for(const dt of [0,.5,1]){
        expect(placed(cord,latch(cord)+dt/60)).toBeCloseTo(placed(arm,latch(arm)+dt*3/60),10);
      }
    }
    expect(latch(catalyst)*60).toBeCloseTo(157,10);
    expect(new Set(arrivals.values()).size).toBe(18);
  });
  it('每根弦随入格同步增加组件数，同材质保持一行，七根弦逐格亮起',()=>{
    const cords=parts.filter(p=>stringPart(p.id)).reverse();
    const firstVisible=[133,136,139,141,144,147,149];
    for(let frame=125;frame<=157;frame++){
      const sec=frame/60,count=firstVisible.filter(at=>at<=frame).length;
      expect(cords.map(p=>placed(p,sec)>0)).toEqual(firstVisible.map(at=>at<=frame));
      const lines=installed(sec).filter(row=>stringPart(row.id));
      expect(lines.map(row=>row.count)).toEqual(count?[count]:[]);
      if(count)expect(lines[0].traits[0].text).toBe('无所不能 I');
      expect(installed(sec).reduce((sum,row)=>sum+row.count,0)).toBe(10+count+Number(frame===157));
    }
    for(const [frame,count] of [[52,0],[53,1],[120,9],[125,10]] as const){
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
    for(const frame of [101,109,117,125,133]){
      expect(scrollAt(frame/60)).toBeCloseTo((frame-101)/8,7);
    }
    expect(scrollAt(149/60)).toBeCloseTo(4,7);
    expect(scrollAt(157/60)).toBeCloseTo(5,7);
    expect(installed(157/60).map(l=>l.count)).toEqual([...Array(10).fill(1),7,1]);
    for(const arm of parts.filter(p=>p.id!=='C'&&!stringPart(p.id))){
      const dx=slot(arm).x-cell(arm).x,dy=slot(arm).y-cell(arm).y;
      expect(Math.hypot(dx,dy)).toBeGreaterThan(.1);
      expect(Math.hypot(dx,dy)).toBeLessThan(3);
    }
  });
  it('完整配方停留到离台，聚合的贴图时钟接到第 330 帧星空',()=>{
    expect(Math.ceil(detach*60)).toBe(188);
    expect(parts.every(p=>placed(p,160/60)===1)).toBe(true);
    expect(assemblyTime(detach)).toBeCloseTo(assemblyStart,8);
    expect(assemblyTime(188/60)-assemblyTime(187/60)).toBeCloseTo(1/60,8);
    expect(assemblyTime(330/60)).toBeCloseTo(5.25,8);
  });
});
