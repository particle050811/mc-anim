import { expect, it } from 'vitest';
import * as T from 'three';
import { rad } from '@engine/core/数学.ts';
import type { EntityModelData, EntityPart, PartPose } from '@engine/model/实体模型.tsx';
import ephemeris from 'asset:数据/天陨/历表';
import stars from 'asset:数据/天陨/亮星';
import sample1 from 'asset:模型/天陨/一阶召唤柱';
import sample2 from 'asset:模型/天陨/二阶召唤柱';
import sample3 from 'asset:模型/天陨/三阶召唤柱';
import sample4 from 'asset:模型/天陨/四阶召唤柱';
import sample5 from 'asset:模型/天陨/凶裂兽';
import sample6 from 'asset:模型/天陨/被同化的牛';
import { orbitRadius, satellite } from './天体.ts';
import { beckonPose } from './召唤柱动作.ts';
import { manglerPose, assimilatedCowPose } from './寄生动作.ts';
import { heavenArrowGeometry, heavenLength, ARROW } from './星冠箭.tsx';

it('原件的地面关节全部能回到对应的方盒树，乱序取帧不改变姿势',()=>{
  const meshes=[sample1,sample2,sample3,sample4,sample5,sample6] as unknown as {models:Record<string,EntityModelData>}[];
  const sample=(i:number,t:number):Record<string,PartPose>=>i===4?manglerPose({ageInTicks:20*t}):
    i===5?assimilatedCowPose({ageInTicks:20*t}):beckonPose((i+1) as 1|2|3|4,t,.42,{body:t<1?.42:0});
  for(const [i,raw] of meshes.entries()){
    const tree=Object.values(raw.models)[0].root;
    const names=new Set<string>();
    function collect(node:EntityPart){
      names.add(node.name);
      for(const child of node.children)collect(child);
    }
    expect(tree.children.map(p=>p.name)).toEqual(['mainbody']);
    collect(tree);
    expect(names.size-1).toBe([65,114,130,204,248,54][i]);
    const end=sample(i,1.36);
    for(const t of [.71,1.4,0,1.05]){
      const pose=sample(i,t);
      expect(Object.keys(pose).filter(name=>!names.has(name))).toEqual([]);
      expect(Object.values(pose).every(p=>[...(p.offset??[]),...(p.rot??[])].every(Number.isFinite))).toBe(true);
    }
    expect(sample(i,1.36)).toEqual(end);
  }
});

it('天堂之箭尖端在原点，六个面都只采样原始箭矢图的前十行',()=>{
  const mesh=heavenArrowGeometry(),p=mesh.getAttribute('position'),uv=mesh.getAttribute('uv');
  expect(p.count).toBe(24);
  expect(mesh.index?.count).toBe(36);
  const ys=Array.from({length:p.count},(_,i)=>p.getY(i));
  expect(Math.min(...ys)).toBeCloseTo(0,7);
  expect(Math.max(...ys)).toBeCloseTo(heavenLength,6);
  expect(ARROW.tipAhead+ARROW.tailBehind).toBeCloseTo(heavenLength);
  expect(Math.max(...Array.from({length:uv.count},(_,i)=>uv.getY(i)))).toBe(10/32);
});

it('实际星图、行星和日月共用同一套地心方向，不丢失反向轴的符号',()=>{
  const ledger=ephemeris as unknown as {earthToSkyRows:[T.Vector3Tuple,T.Vector3Tuple,T.Vector3Tuple];
    bodies:{id:number;ra:number;dec:number;dir:T.Vector3Tuple}[]};
  const [x,y,z]=ledger.earthToSkyRows;
  const basis=new T.Matrix3().set(...x,...y,...z);
  expect(basis.determinant()).toBeCloseTo(1,10);
  const ray=(ra:number,dec:number)=>new T.Vector3(Math.cos(rad(ra))*Math.cos(rad(dec)),Math.sin(rad(ra))*Math.cos(rad(dec)),Math.sin(rad(dec))).applyMatrix3(basis);
  for(const p of ledger.bodies){
    const d=ray(p.ra,p.dec);
    expect(d.distanceTo(new T.Vector3(...p.dir))).toBeLessThan(1e-8);
    if(p.id===10)expect(d.distanceTo(new T.Vector3(0,0,-1))).toBeLessThan(1e-8);
    if(p.id===301)expect(d.distanceTo(new T.Vector3(...satellite).sub(new T.Vector3(0,0,orbitRadius)).normalize())).toBeLessThan(1e-6);
  }
  expect(ledger.bodies).toHaveLength(9);
  const records=stars as unknown as number[][];
  expect(new Set(records.map(row=>row[0])).size).toBe(8782);
  expect(records.every(r=>r.length===5&&r.every(Number.isFinite)&&r[3]<6.5)).toBe(true);
  const sirius=records.find(row=>row[0]===32349)!;
  expect(sirius[1]).toBeCloseTo(101.287155,5);
  expect(sirius[2]).toBeCloseTo(-16.716116,5);
});
