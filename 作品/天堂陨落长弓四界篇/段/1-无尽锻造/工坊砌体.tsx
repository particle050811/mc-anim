// 只读项目从原版取材的面表。正倒楼梯、半砖、灯链、砧座保留原模型的顶点和 UV，合并后由室内灯光统一着色。
import * as T from 'three';
import { useEffect,useMemo } from 'react';
import { blockAtlas } from '@engine/voxel/真实方块图集.ts';
import { faceStride,faceTable,voxelFromState,isFullCube } from '@engine/voxel/真实方块表.ts';
import { workshop } from './工坊营造.ts';

export const smithy=workshop();
type Vertex=[number,number,number];
const sides:Vertex[]=[[1,0,0],[-1,0,0],[0,0,-1],[0,0,1],[0,1,0],[0,-1,0]];
function buildHall(){
  const {original,cell,cols,rows}=blockAtlas();
  const indices:number[]=[],coords:number[]=[],normals:number[]=[],uv:number[]=[],colors:number[]=[],emit:number[]=[];
  const walls=new Set<string>();
  for(const {state,p} of smithy.cells)if(isFullCube(voxelFromState(state)))walls.add(p.join(','));
  const solid=(x:number,y:number,z:number)=>walls.has(x+','+y+','+z);
  const contact=(x:number,h:number,z:number)=>{
    let occ=0;
    for(const dx of [-.08,.08])for(const dy of [-.08,.08])for(const dz of [-.08,.08]){
      const u=Math.floor(x+dx+.5),v=Math.floor(h+dy),w=Math.floor(z+dz+.5);
      if(smithy.occupied(u,v,w))occ++;
    }
    return Math.max(.52,1-Math.max(0,occ-3)*.123);
  };
  for(const {state,p:[x,y,z]} of smithy.cells){
    const id=voxelFromState(state),data=faceTable[id];
    if(!data?.length)throw Error('工坊缺方块原件 '+state);
    for(let k=0;k<data.length;k+=faceStride){
      const side=sides[data[k+1]];
      if(side&&solid(x+side[0],y+side[1],z+side[2]))continue;
      const offset=coords.length/3;
      const tex=data[k+2];
      const glow=state.includes('lantern')?3.5:state.endsWith('glowstone')?1.2:0;
      const window=state.includes('stained_glass');
      const normal:Vertex=[data[k+26],data[k+28],-data[k+27]];
      for(let n=0;n<4;n++){
        const u=data[k+6+3*n],v=data[k+7+3*n],w=data[k+8+3*n];
        const q:Vertex=[x+u-.5,y+w,z-v+.5];
        coords.push(...q);
        normals.push(...normal);
        const [a,b]=[data[k+18+n*2],data[k+19+n*2]];
        const margin=.42/cell;
        uv.push((tex%cols+margin+(1-2*margin)*a)/cols,(Math.floor(tex/cols)+margin+(1-2*margin)*b)/rows);
        const shade=contact(...q);
        const light=(.95+.05*Math.cos(1.37*x+z*3.91))*shade;
        const fade=window?.48+.4*shade:light;
        colors.push(fade,fade,fade);
        emit.push(window?.16:glow);
      }
      indices.push(offset,offset+2,offset+1,offset,offset+3,offset+2);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('forgeGlow',new T.Float32BufferAttribute(emit,1));
  const mat=new T.MeshStandardMaterial({map:original,vertexColors:true,roughness:.81,metalness:.055,alphaTest:.67});
  mat.onBeforeCompile=(sh)=>{
    sh.vertexShader='attribute float forgeGlow;varying float heat; varying vec3 hallPoint;\n'+sh.vertexShader.replace('#include <project_vertex>',`
      hallPoint=position; heat=forgeGlow;
      #include <project_vertex>
    `);
    sh.fragmentShader='varying float heat; varying vec3 hallPoint;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 p=hallPoint.xz;
      if(hallPoint.y<.01){
        // 炉沿、砧脚、工具墙的接触暗部跟着格心。两道炉光在砧脚后方留下交错的短影。
        float body=max(abs(p.x),abs(p.y));
        vec2 legs=abs(abs(p)-.375);
        float under=1.-smoothstep(.32,.79,body);
        float feet=1.-smoothstep(.088,.264,max(legs.x,legs.y));
        float floorLight=1.-.61*under-.26*feet;
        floorLight*=1.-.34*exp(-length(p-vec2(.44,.44))*1.68);
        floorLight*=1.-.4*smoothstep(1.6,3.22,-p.y);
        outgoingLight*=floorLight;
      }
      outgoingLight+=diffuseColor.rgb*heat;
      #include <opaque_fragment>
    `);
  };
  return {geo,mat};
}
export function Masonry(){
  const {geo,mat}=useMemo(buildHall,[]);
  useEffect(()=>()=>{geo.dispose();mat.dispose();},[geo,mat]);
  return <mesh geometry={geo} material={mat} dispose={null}/>;
}
