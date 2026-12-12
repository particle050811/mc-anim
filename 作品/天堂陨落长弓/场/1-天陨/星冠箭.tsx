import { useEffect, useMemo } from 'react';
import * as T from 'three';
import type { Rgb } from '@库/特效/命中火花状态.ts';

const sea: Rgb=[.056,.73,1.83], amber: Rgb=[1.85,.69,.092], pearl: Rgb=[2.65,2.19,1.42];
const ink: Rgb=[.032,.018,.094], dusk: Rgb=[.13,.07,.29], bronze: Rgb=[.44,.17,.036];
const ice: Rgb=[.22,1.43,2.08];
const step=.12;
const rows=38;
export const crownLength=rows*step;

// 小格雕出的箭簇和四瓣尾羽沿用母箭的冷芯与暖边。仅写边界面，俯视时能看见暗面和羽片间隙。
function facets(){
  const voxels=new Map<number,Rgb>();
  const id=(x:number,y:number,z:number)=>(y*16+z+7)*16+x+7;
  const tip=[0,0,1,1,2,2,3,4,4];
  for(let y=0;y<rows;y++)for(let z=-4;z<=4;z++)for(let x=-4;x<=4;x++){
    const radius=Math.abs(x)+Math.abs(z), cross=x===0||z===0;
    let tint:Rgb|undefined;
    if(y<tip.length){
      const width=tip[y];
      if(radius<=width && (cross||radius<=2)) tint=radius===width?pearl:radius+1===width?ice:dusk;
    } else if(y<12){
      if(radius===0)tint=bronze;
      if(cross&&radius===1)tint=amber;
      if(cross&&radius>=y-7&&radius<=4)tint=radius===4?amber:ink;
    } else if(y<27){
      if(radius===0)tint=ink;
      if(cross&&radius===1)tint=y===12||y===14||y===25||y===26?amber:
        y>=17&&y<=21?(y===19?pearl:sea):y%3===0?dusk:ink;
      if(radius===2&&x!==0&&z!==0&&(y===12||y===25))tint=bronze;
    } else {
      if(radius===0)tint=y===37?pearl:ink;
      if(cross&&radius===1&&y<37)tint=y===35?amber:dusk;
      if(cross&&radius>=2&&radius<=4) {
        const line=y-26-radius;
        if(line>=0&&line<=5)tint=line===0?amber:line===1||line===5?ice:line===4?sea:ink;
      }
    }
    if(tint)voxels.set(id(x,y,z),tint);
  }
  const box=new T.BoxGeometry(),pos=box.getAttribute('position'),nor=box.getAttribute('normal');
  const coords:number[]=[], colors:number[]=[], indices:number[]=[];
  for(const [k,color] of voxels){
    const x=(k%16)-7,z=(Math.floor(k/16)%16)-7,y=Math.floor(k/256);
    for(let face=0;face<6;face++){
      const i=face*4,nx=nor.getX(i),ny=nor.getY(i),nz=nor.getZ(i);
      if(voxels.has(id(x+nx,y+ny,z+nz)))continue;
      const shade=.78+.21*ny+.11*nx-.16*nz;
      const offset=coords.length/3;
      for(let j=i;j<i+4;j++){
        coords.push(step*(x+pos.getX(j)),step*(y+.5+pos.getY(j)),step*(z+pos.getZ(j)));
        colors.push(color[0]*shade,color[1]*shade,color[2]*shade);
      }
      for(let j=face*6;j<(face+1)*6;j++)indices.push(offset+box.index!.getX(j)-i);
    }
  }
  box.dispose();
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  return geo;
}

/** 尖端在局部原点，箭尾沿 +Y。绕纵轴的角度给弧度。 */
export function CrownArrow({spin}:{spin:number}){
  const geometry=useMemo(facets,[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} rotation={[0,spin,0]}>
    <meshBasicMaterial vertexColors fog={false} toneMapped={false}/>
  </mesh>;
}
