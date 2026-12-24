import { it,expect } from 'vitest';
import { stateName,voxelFromState } from '@engine/voxel/真实方块表.ts';
import { workshop } from './工坊营造.ts';
import { catalogue } from '../../场/1-天陨/材料.ts';
import { mergeTraits,omnipotentSlots } from '../../场/1-天陨/匠魂词条.ts';
import { toolSelections } from './工具选择.ts';
import { modTools } from '@库/界面/匠魂模组工具.ts';

it('熔星坊从入口到主砧、浇筑台和部件制作台都有一格宽两格高的通路',()=>{
  const hall=workshop();
  expect(hall.rooms[0].entry).toEqual(hall.paths[0].points[0]);
  for(const path of hall.paths)for(let k=1;k<path.points.length;k++){
    const [x,y,z]=path.points[k-1],[u,v,w]=path.points[k];
    expect(v).toBe(y);
    expect(x===u||w===z).toBe(true);
    const steps=Math.abs(u-x)+Math.abs(w-z);
    for(let t=0;t<=steps;t++){
      const a=x+t*Math.sign(u-x),b=z+t*Math.sign(w-z);
      expect(hall.occupied(a,y-1,b)).toBe(true);
      expect(hall.occupied(a,y,b)||hall.occupied(a,y+1,b)).toBe(false);
    }
  }
  for(const state of new Set(hall.cells.map(b=>b.state))){
    const voxel=voxelFromState(state);
    expect(voxel).toBeGreaterThan(0);
    expect(stateName(voxel)).toBe(state);
  }
  const at=(x:number,y:number,z:number)=>hall.machines.find(m=>m.at[0]===x&&m.at[1]===y+.5&&m.at[2]===z)?.kind;
  expect(at(0,0,0)).toBe('toolforge');
  for(const x of [-4,-2]){
    expect(at(x,1,-4)).toBe('drain');
    expect(at(x,1,-3)).toBe('faucet');
    expect(at(x,0,-3)).toBe(x===-4?'castingBasin':'castingTable');
  }
  expect([-6,-5,-4].map(z=>at(0,1,z))).toEqual(['channelStart','channel','channelDown']);
  expect(at(0,0,-4)).toBe('castingBasin');
});
it('工具栏的 33 格含 10 件新增原模组工具，砧板剑按原包的 30 刻循环',()=>{
  expect(toolSelections.forge.buttons.length).toBe(33);
  expect(toolSelections.forge.last.key).toBe('heaven');
  expect(modTools).toHaveLength(10);
  const lastSword=toolSelections.forge.buttons[27];
  expect(lastSword).toMatchObject({key:'lastSword',name:'最终之剑',x:44,y:110});
  expect(lastSword.layers).toHaveLength(1);
  expect(lastSword.animation).toMatchObject([{size:32,ticks:[0]}]);
  expect(new Set(toolSelections.forge.buttons.map(v=>v.key)).size).toBe(33);
  expect(toolSelections.station.buttons.some(v=>v.key==='lastSword')).toBe(false);
  expect(modTools.find(v=>v.key==='manaitaSword')?.animation[0].ticks).toHaveLength(30);
  expect(modTools.find(v=>v.key==='infinitySword')?.animation.map(v=>v.ticks.length)).toEqual([30,56]);
});
it('用户指定的上半五臂保留，十臂互异，七弦同级词条单独累加',()=>{
  const arms=Array.from('0123456789',id=>catalogue[id].name);
  expect(arms.slice(0,5)).toEqual(['渐消物质弓臂','万魂弓臂','苍星弓臂','无尽弓臂','末晶石弓臂']);
  expect(new Set(arms).size).toBe(10);
  for(const n of 'abcdefg'){
    expect(catalogue[n].name).toBe('闪耀多彩合金弓弦');
    expect(mergeTraits(catalogue,[n])[0].text).toBe('无所不能 I');
  }
  const final=mergeTraits(catalogue);
  expect(final).toHaveLength(20);
  expect(final.map(t=>t.text)).toEqual(expect.arrayContaining(['无所不能 VII','进化 III','魂魄出窍 III','爱石','苍穹落星 I']));
  expect(omnipotentSlots(final)).toBe(4);
  expect(mergeTraits(catalogue,['0','C'])).toEqual([]);
});
