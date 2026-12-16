// 弓臂每格都有正反面和露出的台阶。正反面一同变形，贴图不从侧壁滑出去。
// 物品轴 s 沿左下到右上，w 朝弓背。顶点和弦梢的目标位置使用同一个弧度函数。
import * as T from 'three';
import { useMemo, useEffect } from 'react';
import { lerp } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { receiveSec,releaseSec } from './时间线.ts';
import { skyInlay } from './星弓/星野.ts';
import type { LimbCell } from './星银弓臂.ts';

export const gripDepth=Math.SQRT2/8;
export const threadAt=(tension:number)=>-Math.SQRT2/16*(1+3*tension);
const root=.53, inv=Math.SQRT1_2;
const objectPoint=(s:number,w:number,z:number):V3=>[(s-w)*inv,(s+w)*inv,z];
const displaced=(s:number,w:number,pull:number):V3=>{
  const curve=s*s/.36*pull;
  return [s*(1-.071*curve), w-.074*curve, 0];
};
export const stringPin=(side:number,tension:number):V3=>displaced(root*side,threadAt(0),tension);
export const flexAt=(time:number,draw:number)=>{
  const age=time-releaseSec;
  if(age<0)return draw;
  // 离弦后在约两个画格内回弹。余振减幅快于箭尾的耗散。
  return Math.exp(-22*age)*Math.cos(78*age);
};

export function relicGeometry(cells:(LimbCell|undefined)[]){
  const cores:number[]=[];
  let core=0;
  const positions:number[]=[],tension:number[]=[],normals:number[]=[],colours:number[]=[],indices:number[]=[];
  const colour=new T.Color();
  const face=(points:V3[],normal:V3)=>{
    const base=positions.length/3;
    for(const [x,y,z] of points){
      const [s,w]=displaced((x+y)*inv,(y-x)*inv,1);
      positions.push(x,y,z);
      tension.push(...objectPoint(s,w,z));
      normals.push(...normal);
      cores.push(normal[2]!==0||core<0 ? core : 0);
      colours.push(colour.r,colour.g,colour.b);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  };
  const height=(x:number,y:number)=>x<0||y<0||x>=64||y>=64 ? 0 : cells[64*y+x]?.depth??0;
  cells.forEach((cell,index)=>{
    if(!cell)return;
    const x=index%64,y=Math.floor(index/64),z=cell.depth;
    const x0=x/64-.5,x1=x0+1/64,y1=.5-y/64,y0=y1-1/64;
    colour.setHex(cell.colour);
    core=cell.core??0;
    face([[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]],[0,0,1]);
    face([[x1,y0,-z],[x0,y0,-z],[x0,y1,-z],[x1,y1,-z]],[0,0,-1]);
    // 相邻格同高时省掉内壁。高低差只补露出的侧边，避免叠壳重面闪烁。
    const wall=(ax:number,ay:number,bx:number,by:number,normal:V3)=>{
      const next=height(x+normal[0],y-normal[1]);
      if(next>=z)return;
      const band=(lo:number,hi:number)=>face([[ax,ay,lo],[bx,by,lo],[bx,by,hi],[ax,ay,hi]],normal);
      if(!next)band(-z,z);
      else{band(-z,-next);band(next,z)}
    };
    wall(x0,y1,x0,y0,[-1,0,0]);wall(x1,y0,x1,y1,[1,0,0]);
    wall(x0,y0,x1,y0,[0,-1,0]);wall(x1,y1,x0,y1,[0,1,0]);
  });

  // 原纹版的弦头贴着大方格的角。若外棱超出实心格，仅在已进入弓臂的末段收窄，中心仍落在原锚点。
  // 星河试样稍加宽流彩弦，让远景也能读出轮廓。弦的亮度与过渡版保持一致。
  const radius=cells.some(cell=>cell?.core) ? .00328 : .0027;
  const inset=radius*.46;
  const taper=[-1,1].some(side=>{
    const [x,y]=objectPoint(side*root,threadAt(0)-radius,0);
    return !height(Math.floor((x+.5)*64),Math.floor((.5-y)*64));
  });
  const corners=[
    [-radius+inset,radius],[radius-inset,radius],[radius,radius-inset],[radius,-radius+inset],
    [radius-inset,-radius],[-radius+inset,-radius],[-radius,-radius+inset],[-radius,radius-inset],
  ];
  for(const side of taper?[-1,-.972,0,.972,1]:[-1,0,1]){
    const base=positions.length/3;
    const extent=Math.abs(side);
    const [pinS,pinW]=stringPin(Math.sign(side),1);
    const s=pinS*extent,w=extent===1?pinW:lerp(threadAt(1),pinW,extent);
    const scale=taper&&extent===1 ? .04 : 1;
    for(const [offset,z] of corners){
      positions.push(...objectPoint(side*root,threadAt(0)+offset*scale,z*scale));
      tension.push(...objectPoint(s,w+offset*scale,z*scale));
      // 零法线标出弦。此时只读第一通道作为光色坐标。
      normals.push(0,0,0);
      cores.push(0);
      colours.push(side*root,0,0);
    }
    if(side!==-1)for(let j=0;j<8;j++){
      const a=base+j,b=base+(j+1)%8;
      indices.push(a-8,b-8,b,a-8,b,a);
    }
    if(extent===1)for(let j=1;j<7;j++)indices.push(base,base+j,base+j+1);
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('core',new T.Float32BufferAttribute(cores,1));
  for(const [key,values] of [
    ['position',positions],['tension',tension],['normal',normals],['tint',colours],
  ] as const)geo.setAttribute(key,new T.Float32BufferAttribute(values,3));
  return geo;
}

const vertex=/* glsl */`
attribute vec3 tension,tint;
attribute float core;
varying vec3 grain;
varying vec2 eye;
uniform float pull;
varying vec3 paint;
varying float light;
void main(){
  vec3 p=mix(position,tension,pull);
  paint=tint;
  grain=vec3(position.xy,core);
  light=-1.;
  if(dot(normal,normal)>.5){
    vec3 n=normalize(normalMatrix*normal);
    float diffuse=max(0.,dot(n,normalize(vec3(.36,.82,.42))));
    light=mix(.29+.37*diffuse,.81+.08*abs(n.z),abs(normal.z));
  }
  vec4 view=modelViewMatrix*vec4(p,1.);
  eye=normalize((-view.xyz)*mat3(modelViewMatrix)).xy;
  gl_Position=projectionMatrix*view;
}`;

const fragment=skyInlay+/* glsl */`
varying vec3 grain;
varying vec2 eye;
varying vec3 paint;
varying float light;
uniform float time,charge,breath;
uniform vec3 prism[8];
void main(){
  if(light<0.){
    float s=paint.x;
    float t=fract(.81*s-time*.217+.42)*8.;
    int i=int(t);
    vec3 silk=mix(prism[i],prism[(i+1)%8],smoothstep(.0,1.,fract(t)));
    float flash=exp(-abs(fract(time*.72+s*.63)-.5)*38.);
    // 12-14 用户要求流彩全程有光晕。按色相等比补亮，给星幕的 1.01 泛光阈值留出余量。
    // 先补底光再叠移动高光，避免高光在蓝紫段被亮度下限吞掉。
    vec3 thread=silk*(1.55+1.31*charge+.42*breath)+vec3(.031);
    float luma=dot(thread,vec3(.2126,.7152,.0722));
    thread*=max(1.,1.24/luma);
    gl_FragColor=vec4(thread+vec3(.14*flash),1.);
    return;
  }
  float cyan=smoothstep(.08,.29,paint.g-paint.r);
  vec3 metal=paint*light+vec3(.006,.008,.019)*(.28+.72*light);
  vec3 colour=mix(metal,paint*light*1.58,cyan);
  if(abs(grain.z)>.001)colour=enamel(colour,grain,eye,time,charge);
  gl_FragColor=vec4(colour,1.);
}`;

export function Relic({time,charge,draw,tones,breath,limbs}:{
  time:number;charge:number;draw:number;tones:V3[];breath:number;
  limbs:()=>(LimbCell|undefined)[];
}){
  const geo=useMemo(()=>relicGeometry(limbs()),[limbs]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return <mesh geometry={geo} frustumCulled={false}>
    <shaderMaterial side={T.DoubleSide} vertexShader={vertex} fragmentShader={fragment}
      uniforms={{time:{value:time},elapsed:{value:time-receiveSec},draw:{value:draw},
        charge:{value:charge},pull:{value:flexAt(time,draw)},
        breath:{value:breath},prism:{value:tones.map(v=>new T.Vector3(...v))}}}/>
  </mesh>;
}
