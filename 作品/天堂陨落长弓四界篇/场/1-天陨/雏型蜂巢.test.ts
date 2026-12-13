import { expect, it } from 'vitest';
import type { EntityPart } from '@engine/model/实体模型.tsx';
import { mthCos, mthSin } from '@engine/anim/关键帧动画.ts';
import { protoModel, protoPose } from './雏型蜂巢动作.ts';
import { protoCrown, protoSite } from './雏型蜂巢站位.ts';
import { cloudArrowHeight } from './地形.ts';
import { cutTime } from './地壳.ts';

it('雏型蜂巢的常态模型、动作和原始骨架对齐，含三轴缩放与瞳孔追踪',()=>{
  const parts=new Map<string,EntityPart>();
  const walk=(p:EntityPart)=>{parts.set(p.name,p);p.children.forEach(walk);};
  walk(protoModel.root);
  expect(protoModel.texSize).toEqual([512,512]);
  expect(protoModel.root.children.map(p=>p.name)).toEqual(['Proto']);
  expect(parts.size-1).toBe(351);
  expect([...parts.values()].reduce((n,p)=>n+p.cubes.length,0)).toBe(359);
  const first=protoPose(.7,-.25,false);
  expect(Object.keys(first)).toHaveLength(81);
  expect(Object.keys(first).filter(name=>!parts.has(name))).toEqual([]);
  expect(Object.values(first).filter(p=>p.scale)).toHaveLength(39);
  expect(first.Pupil.offset).toEqual([-1.5,1,-4.25]);
  expect(first.T1Body3.rot!.slice(1)).toEqual(parts.get('T1Body3')!.pose.rot.slice(1));
  expect(first.Brain11.scale![0]).toBe(Math.fround(1+mthSin(14/8)/8));
  expect(first.Brain14.scale![1]).toBe(Math.fround(1+Math.fround(mthCos(-14/8)/7)));
  expect(first.tongue2.rot![1]).toBe(Math.fround(mthCos(Math.fround(14/6))/2));
  expect(protoPose(.82,.25,true).Pupil.offset).toEqual([1.5,0,-4.25]);
  expect(protoPose(.7,-.25,false)).toEqual(first);
});

it('天堂的触顶脉冲落在雏型蜂巢轴线上的实体顶面',()=>{
  const core=protoModel.root.children[0].children.find(p=>p.name==='Body')!;
  const shaft=core.children.find(p=>p.name==='BodyBase')!;
  const top=shaft.pose.offset[1]+Math.min(...shaft.cubes.map(c=>c.from[1]-c.grow[1]));
  expect(protoCrown).toBeCloseTo(protoSite.base+protoSite.size*(.001-top/16),8);
  expect(cloudArrowHeight(cutTime('sky',0,0)-protoCrown/340)).toBeCloseTo(protoCrown,6);
});
