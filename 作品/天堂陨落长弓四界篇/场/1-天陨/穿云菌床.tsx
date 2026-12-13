// 穿云用较大的存档包。两包的原点相同，取主世界实景的格心与星图的十一处落区。
// 只替换这个镜头的地表与树冠批次，保留水面、天空和体积云的原始深度、颜色与遮挡。
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { png } from '@engine/model/贴图.ts';
import { voxelMaterial } from '@engine/voxel/材质.ts';
import malignant from 'asset:贴图/天陨/malignant_flesh';
import fibrous from 'asset:贴图/天陨/fibrous_flesh';
import myceliumBlock from 'asset:贴图/天陨/mycelium_block';
import myceliumRoots from 'asset:贴图/天陨/mycelium_roots';
import { scars } from './地壳.ts';
import { anchor, locations } from './地形.ts';
import { infectionPattern } from './菌床.ts';
import { plantCover } from './寄染植被.ts';

type Variant='flesh'|'spore';
const regions=scars('earth').map(s=>new T.Vector3(s.x,s.z,s.r));
const declarations=/* glsl */`
varying vec3 flightHit;
uniform vec3 colonies[${regions.length}];
uniform float bedWeight;
uniform sampler2D fleshBlocks, fiberBlocks;
#ifdef SPORE_BED
uniform sampler2D sporeBlocks, rootOverlay;
#endif
${infectionPattern}
`;
const siteDistance=/* glsl */`
  vec2 bed=floor(flightHit.xz+.5);
  float spread=1.e6;
  for(int i=0;i<${regions.length};i++){
    spread=min(spread,length(bed-colonies[i].xy)/colonies[i].z);
  }
`;
const pigment=/* glsl */`
{
  vec3 dx=dFdx(flightHit),dy=dFdy(flightHit);
  float footprint=max(.1,max(length(dx),length(dy)));
  if(spread<1.){
    vec3 side=abs(normalize(cross(dx,dy)));
    vec2 wallBed=bed+(1.-side.y)*floor(flightHit.y)*vec2(.52,.83);
    vec3 bloom=mycelium(wallBed,spread,footprint);
    float mask=bloom.x*(1.-.88*blightPlant), vein=bloom.y, tone=bloom.z;
    vec2 uv=side.y>.5?flightHit.xz:(side.z>.5?flightHit.xy:flightHit.zy);
    vec2 tile=fract(uv+vec2(.5,side.y>.5?.5:0.));
    float lod=clamp(log2(16.*footprint),0.,4.);
    vec3 skin=mix(textureLod(fleshBlocks,tile,lod).rgb,textureLod(fiberBlocks,tile,lod).rgb,
      smoothstep(.47,.84,vein*.5+.55*tone));
    // 保留暗红菌床在云影下的明暗起伏。飞掠时单格纹理已小于像素，成簇的筋脉仍有可见宽度。
    vec3 scattered=clamp(outgoingLight/max(diffuseColor.rgb,vec3(.043)),vec3(.19,.10,.24),vec3(1.72));
    vec3 light=mix(vec3(.86,.61,.82),scattered,.56)*(.55+.45*side.y);
    vec3 flesh=skin*mix(vec3(.27,.11,.30),vec3(1.05,.25,.36),smoothstep(.26,.85,tone));
    vec3 infected=flesh*light+vec3(.136,.004,.011)*vein*(.31+.69*smoothstep(.27,.64,tone));
    #ifdef SPORE_BED
      // Spore 2.2.0j 的菌染泥土、石头和沙子用同一层镂空菌根。向外铺于原土，向内沿筋脉长出菌丝体硬块。
      vec4 roots=textureLod(rootOverlay,tile,lod);
      float rim=smoothstep(.36,.66,spread)*(1.-smoothstep(.68,.98,spread))
        *smoothstep(.23,.78,.56*vein+.44*tone);
      vec3 rooted=outgoingLight*(1.-roots.a)+roots.rgb*light;
      outgoingLight=mix(outgoingLight,rooted,bedWeight*rim);
      float mats=smoothstep(.56,.87,vein)*smoothstep(.17,.51,spread);
      vec3 hyphae=textureLod(sporeBlocks,tile,lod).rgb*light;
      infected=mix(infected,hyphae,.76*mats);
    #endif
    outgoingLight=mix(outgoingLight,infected,.97*mask*bedWeight);
  }
}
`;

// 单格十六像素，远处按屏幕导数取平均色。菌根按镂空块的阈值清空透明像素，缩小后按预乘色合成。
function tileTexture(uri:string,overlay=false){
  const {px,w,h}=png(uri);
  const bytes=overlay?px.slice():px;
  if(overlay)for(let i=0;i<bytes.length;i+=4)if(bytes[i+3]<128)bytes.fill(0,i,i+4);
  const tex=new T.DataTexture(bytes,w,h,T.RGBAFormat);
  tex.colorSpace=T.SRGBColorSpace;
  tex.generateMipmaps=true;
  tex.magFilter=T.NearestFilter;
  tex.minFilter=T.NearestMipmapLinearFilter;
  tex.needsUpdate=true;
  return tex;
}

function flightSkin(variant:Variant){
  const spores=variant==='spore';
  const weight={value:0};
  const plants=plantCover('earth');
  const textures={
    fleshBlocks:tileTexture(malignant),fiberBlocks:tileTexture(fibrous),
    ...(spores?{sporeBlocks:tileTexture(myceliumBlock),rootOverlay:tileTexture(myceliumRoots,true)}:{}),
  };
  const origin=new T.Vector3(...anchor('earth'));
  const sources=['实心','镂空','实心树叶','花草'] as const;
  const patched=new Map<T.Material,T.Material>();
  const originals=new Map<T.Mesh,T.Material|T.Material[]>();
  for(const kind of sources){
    const base=voxelMaterial(kind);
    const clone=base.clone();
    clone.onBeforeCompile=(shader,renderer)=>{
      base.onBeforeCompile(shader,renderer);
      plants.attach(shader,base);
      shader.uniforms.bedWeight=weight;
      shader.uniforms.earthOrigin={value:origin};
      shader.uniforms.colonies={value:regions};
      for(const [name,tex] of Object.entries(textures))shader.uniforms[name]={value:tex};
      // 实心批绘制在 begin_vertex 中先施加区段偏移和格距，之后才可由 modelMatrix 取世界格号。
      shader.vertexShader='varying vec3 flightHit; uniform vec3 earthOrigin;\n'+shader.vertexShader
        .replace('#include <project_vertex>','flightHit=(modelMatrix*vec4(transformed,1.)).xyz-earthOrigin;\n#include <project_vertex>');
      shader.fragmentShader=(spores?'#define SPORE_BED\n':'')+declarations+shader.fragmentShader
        .replace('#include <clipping_planes_fragment>',siteDistance+'\n#include <clipping_planes_fragment>')
        .replace('#include <opaque_fragment>',pigment+'\n#include <opaque_fragment>');
    };
    clone.customProgramCacheKey=()=>base.customProgramCacheKey()+'|穿云菌床植被|'+variant;
    patched.set(base,clone);
  }
  const apply=(node:T.Object3D)=>{
    if(!(node instanceof T.Mesh))return;
    // 批绘制使用单材质，按区段绘制使用单元素数组。两种出图路径都要消掉健康植被。
    const current=node.material;
    if(Array.isArray(current)){
      if(!current.some(m=>patched.has(m)))return;
      originals.set(node,current);
      node.material=current.map(m=>patched.get(m)??m);
    }else{
      const clone=patched.get(current);
      if(!clone)return;
      originals.set(node,current);
      node.material=clone;
    }
  };
  const dispose=()=>{
    // 不在当前视锥里的批次也会被缓存，卸载时逐个还原。
    originals.forEach((base,node)=>{
      const current=node.material;
      if(Array.isArray(base)){
        if(Array.isArray(current)&&current.every((m,i)=>m===(patched.get(base[i])??base[i])))node.material=base;
      }else if(current===patched.get(base))node.material=base;
    });
    plants.dispose();
    patched.forEach(material=>material.dispose());
    Object.values(textures).forEach(tex=>tex.dispose());
  };
  return {apply,weight,dispose};
}

type Props={variant:Variant;origin:readonly number[];weight:number;children:ReactNode};
export function FlightBed({variant,origin,weight,children}:Props){
  const ref=useRef<T.Group>(null);
  const skin=useMemo(()=>flightSkin(variant),[variant]);
  useLayoutEffect(()=>skin.dispose,[skin]);
  useFrame(()=>{
    skin.weight.value=weight;
    ref.current?.traverse(skin.apply);
  },-.1);
  if(origin.some((v,i)=>v!==locations.earth.origin[i]))throw new Error('穿云地形包原点变化，请核对主世界聚落');
  return <group ref={ref} rotation={[-Math.PI/2,0,0]}>{children}</group>;
}
