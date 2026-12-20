import { it, expect } from 'vitest';
import { endRainFrame, rainStride } from './末地视场.ts';
import { endStrikeAreas } from './地壳.ts';
import { locations } from './地形.ts';
import { ringUnit } from './末地规模.ts';

const [cx,,cz]=locations.end.center;
const footprint=endStrikeAreas().reduce((sum,n)=>sum+n,0)/endStrikeAreas().length;

it('可见染区决定数量，外环、近岛共用一支主光，空环不承接落点',()=>{
  for(const frame of [1929,1973,2054,2069,2098,2120,2121,2184]){
    const packet=endRainFrame((frame-2121)/60);
    const {data,area,count,required,lead}=packet;
    expect(required).toBe(Math.ceil(area.infected/footprint));
    expect(data.length).toBe(rainStride*count);
    let sum=0,outer=0,invalid=0;
    for(let j=0;j<data.length;j+=rainStride){
      const x=cx+data[j],z=cz+data[j+1],weight=data[j+7],radius=Math.hypot(x,z);
      if(Math.floor((radius/ringUnit)**2)%2 || (radius>200&&radius<900))invalid++;
      if(data[j+3]<=data[j+2]||data[j+6]<=0||!Number.isInteger(weight)||weight<1)invalid++;
      if(radius>=3*ringUnit)outer+=weight;
      sum+=weight;
    }
    expect(invalid).toBe(0);
    expect(sum+lead).toBe(required);
    if(frame===1929||frame===1973){
      expect(count).toBeGreaterThan(30000);
      expect(outer/required).toBeGreaterThan(.56);
      expect(Math.abs(outer/required-area.outer/area.infected)).toBeLessThan(.035);
    }else if(frame===2054){
      expect(required).toBeGreaterThan(30);
      expect(count+lead).toBe(required);
      expect(endRainFrame((frame-2121)/60,360).required).toBe(required);
    }else if(frame>=2098){
      expect(count).toBe(0);
      expect(lead).toBe(1);
    }
  }
});

it('无序取样不换位置，清场后扩大的取景不重复派星',()=>{
  const before=endRainFrame(-67/60);
  const retreat=endRainFrame(215/60);
  expect(retreat.count).toBe(0);
  expect(retreat.area.remaining).toBeLessThan(retreat.area.infected);
  expect(endRainFrame(-67/60).data).toEqual(before.data);
});
