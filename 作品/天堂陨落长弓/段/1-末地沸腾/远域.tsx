import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { png } from '@engine/model/贴图.ts';
import farField from 'asset:贴图/天陨/末地分布外圈';
import nearField from 'asset:贴图/天陨/末地分布内圈';
import { mulberry32 } from '@engine/core/数学.ts';
import { infectionPattern } from '../../场/1-天陨/菌床.ts';
import { endCoast, islandCoverage } from './岛影.ts';
import { Purge } from '../../场/1-天陨/清场.tsx';
import { endRingRadius, locations } from '../../场/1-天陨/地形.ts';
import { scars } from '../../场/1-天陨/地壳.ts';
import { space } from '../../场/1-天陨/星幕.tsx';
import { toIsland } from './地形视图.ts';

const centre = locations.end.center;
const [cx,cy,cz] = centre;
const earthward = /* glsl */ `
varying vec3 line;
varying float pixelAngle;
void main(){
  // 用实际相机的投影矩阵逆解世界射线，长焦和偏移视锥也与地形一致。
  vec4 view = inverse(projectionMatrix)*vec4(position.xy,0.,1.);
  line = view.xyz*mat3(viewMatrix);
  pixelAngle=1./(360.*projectionMatrix[1][1]);
  gl_Position = vec4(position.xy,0.,1.);
}`;

// 首条分界取实测的 8√(2³¹) 格。以平方半径的周期积分消解小于一个像素的环带。
const atlas = /* glsl */ `
varying vec3 line;
varying float pixelAngle;
uniform float time, ring, plane;
uniform vec4 region;
uniform sampler2D coast, nearMap, farMap;
uniform vec3 wounds[6];
uniform vec2 origin;
`+space+infectionPattern+/* glsl */ `
float islandLength(float b) {
  float cycles=floor(.5*b);
  return cycles+clamp(b-2.*cycles,0.,1.);
}
float veil(vec2 world, float scale, float footprint) {
  float mask=1.-smoothstep(.22,.93,footprint/scale);
  return mask*(field(world/scale)-.5);
}
void main() {
  vec3 ray=normalize(line);
  float height=cameraPosition.y-plane;
  vec2 world=cameraPosition.xz+height*ray.xz/max(.01,-ray.y);
  vec2 v=world/ring;
  float band=dot(v,v), radius=sqrt(band);
  float span=clamp(fwidth(band),.0001,4.);
  float land=band<.5 ? 1. : clamp((islandLength(band+.5*span)-islandLength(band-.5*span))/span,0.,1.);
  float footprint=max(.5,max(length(dFdx(world)),length(dFdy(world))));
  // 岛链在多个尺度有连续的起伏。每一层只在方格大于像素时参与，防止高速推进时光栅闪动。
  float ridge=.45*veil(world,124000.,footprint)+.29*veil(world,21700.,footprint)
       +.21*veil(world,3540.,footprint)+.17*veil(world,487.,footprint)+.13*veil(world,59.,footprint);
  float nominal=height*pixelAngle;
  float regional=.5+.68*veil(world+320.,1056.,footprint)+.39*veil(world,192.,footprint);
  float grain=.5+veil(world,52.,footprint);
  float metres=length(world);
  float shelf=.5+.48*veil(world,13400.,footprint)+.66*veil(world,3150.,footprint)
       +.61*veil(world,701.,footprint)+.42*veil(world,158.,footprint);
  float basins=smoothstep(.25,.68,shelf);
  // 环带的色调先收束到各岛的面积平均。面积只按镜头高度变化，4K 与 720p 同时换层。
  float density=mix(clamp(.65+ridge*.73+.1*(regional-.5),.26,.91),.19+.33*basins,
                    1.-smoothstep(212.,2300.,nominal));

  // 实存档覆盖范围用原坐标采样。用岛弧间隙做边界，避免方形粗图边缘浮在镜头下。
  vec2 bed=floor(world-origin+.5);
  float spread=2.;
  for(int i=0;i<6;i++)spread=min(spread,length(bed-wounds[i].xy)/wounds[i].z);
  vec2 raw=vec2(world.x,-world.y)-region.xy;
  vec2 basin=(world-vec2(1310.,187.))/vec2(1440.,957.);
  float edge=length(basin)+.28*(field(world/361.)-.5)+.12*(field(world/128.)-.5);
  float survey=1.-smoothstep(.69,.935,edge);
  survey=max(survey,max(1.-smoothstep(135.,240.,metres),1.-smoothstep(.61,1.1,spread)));
  vec2 margin=min(raw,region.zw-raw);
  survey*=smoothstep(61.,409.,min(margin.x,margin.y)+82.*(field(world/102.)-.5));
  float cover=texture2D(coast,raw/region.zw).r;

  // 用 Java 版实际世界生成器在各自原坐标采样。内圈沿 X、Z 正向各 4096 列，每列相隔八格。
  // 地表网格与噪声预采样的 Z 轴相反，只对上面取自区段的 coast 反号。
  float areaLimit=max(abs(world.x),abs(world.y));
  float inner=texture2D(nearMap,world/32768.+.5).r;
  // 再远的群岛每三十二格取面积平均。超出采样范围时过渡到环带频谱，端点不作平铺。
  float distant=texture2D(farMap,world/131072.+.5).r;
  float outer=mix(inner,distant,smoothstep(12800.,16200.,areaLimit));
  outer=mix(outer,density,smoothstep(49300.,64900.,areaLimit));
  float blocks=1.-smoothstep(1.3,5.9,nominal);
  float fleck=hash21(floor(world/6.));
  float observed=mix(outer,cover,survey);
  float local=smoothstep(1.58,2.42,time);
  float area=mix(density,observed,local);
  float macro=smoothstep(72.,920.,nominal);
  float front=.15+6.7*time;
  float spent=1.-smoothstep(front-.49,front+.16,radius+.14*ridge);
  float rim=exp(-abs(radius-front+.087*ridge)*14.);
  float flare=exp(-abs(radius-front+.28*ridge)*3.3);
  float stain=smoothstep(.19,.41,ridge+.25*(regional-.5));
  vec3 farStone=vec3(.075,.09,.059)*(.78+.77*ridge+.36*grain);
  farStone=mix(farStone,vec3(.29,.012,.025)*(.47+grain),stain*(1.-spent));
  farStone+=spent*vec3(.013,.021,.05)*(.75+.45*grain);
  farStone+=vec3(.26,1.21,2.65)*(rim*(.62+.99*grain)+flare*.18)*(.69+ridge);
  // 核心区的寄染估算与大地崩解共用散布坐标和阈值。细于采样足迹的颗粒按面积平均，
  // 在岛群刚可辨认时把该处交给负责真实方块的同一份材质，避免近景再换一次色块。
  vec3 growth=mycelium(bed,spread,footprint);
  float red=growth.x;
  vec3 rock=vec3(.391,.351,.235)*(.93+.13*grain+.21*ridge);
  vec3 tissue=vec3(.114,.009,.033)*(.21+growth.z*1.32)+vec3(.026,.003,.008)*growth.y;
  // 末地石上的紫颂斑点在同一世界格内保持不动，随纹素逐步可辨。
  float chorus=smoothstep(.54,.75,.56*field(floor(world/6.)*.089)+.44*fleck);
  rock=mix(rock,vec3(.071,.039,.115),blocks*chorus*.34);
  rock*=1.+blocks*(fleck-.5)*.089;
  vec3 island=mix(rock,tissue,.92*red)*(.42+.58*smoothstep(1.97,2.79,time));
  vec3 archipelago=mix(vec3(.088,.067,.115),vec3(.155,.136,.098),basins);
  archipelago+=vec3(.046,.071,.102)*max(0.,ridge);
  archipelago=mix(archipelago,vec3(.154,.041,.053),smoothstep(.67,.88,shelf)*.42);
  vec3 color=mix(mix(archipelago,island,smoothstep(1.61,2.47,time)),farStone,macro);
  float horizon=exp(-abs(ray.y+.035)*5.);
  vec3 abyss=vec3(.015,.003,.033)+.24*cosmos(ray)+horizon*vec3(.11,.028,.156);
  abyss=mix(abyss,vec3(.012,.009,.023),macro*.75);
  vec3 pigment=mix(abyss,color,area*land);
  // 粗级区段尚在视野中央时沿用同种子的八格投影。等实际岛面占满画幅，再从岸线内向外交给体素。
  float detail=1.-smoothstep(1090.,2480.,height);
  float alpha=(1.-detail*survey)*smoothstep(780.,1380.,height);
  gl_FragColor=vec4(pigment,alpha);
}`;

function Horizon({sec}:{sec:number}){
  const texture=useMemo(()=>{
    const sampleMap=(src:string)=>{
      // PNG 的 RGBA 是四个相邻列的原始数据，不做颜色空间、透明度或翻转变换。
      const {px,w,h}=png(src);
      if(w*4!==4096||h!==4096)throw new Error('末地覆盖率采样尺寸不匹配');
      const result=new T.DataTexture(px,4*w,h,T.RedFormat);
      result.minFilter=T.LinearMipmapLinearFilter;
      result.magFilter=T.LinearFilter;
      result.generateMipmaps=true;
      result.needsUpdate=true;
      return result;
    };
    const map=new T.DataTexture(islandCoverage(),endCoast.width,endCoast.height,T.RedFormat);
    map.minFilter=T.LinearMipmapLinearFilter;
    map.magFilter=T.LinearFilter;
    map.generateMipmaps=true;
    map.needsUpdate=true;
    return {coast:map,near:sampleMap(nearField),far:sampleMap(farField)};
  },[]);
  useEffect(()=>()=>Object.values(texture).forEach(m=>m.dispose()),[texture]);
  const {x,y,width,height,step}=endCoast;
  const marks=useMemo(()=>scars('end').map(s=>new T.Vector3(s.x,s.z,s.r)),[]);
  return <mesh frustumCulled={false} renderOrder={-90}>
    <planeGeometry args={[2,2]}/>
    <shaderMaterial transparent depthWrite={false} depthTest={false} vertexShader={earthward} fragmentShader={atlas}
      uniforms={{
        coast:{value:texture.coast},nearMap:{value:texture.near},farMap:{value:texture.far},region:{value:new T.Vector4(x,y,width*step,height*step)},origin:{value:new T.Vector2(cx,cz)},
        wounds:{value:marks},time:{value:sec},ring:{value:endRingRadius},plane:{value:cy},
      }}/>
  </mesh>;
}

// 只有宏观尺度画箭群。宽环、内环、深处岛群分配不同的世界长度，在同一台相机下随俯冲自行离开视锥。
function makeRain(){
  const rand=mulberry32(51229);
  const mesh=new T.InstancedBufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));
  mesh.setIndex([0,1,2,0,2,3]);
  const sites:number[]=[], styles:number[]=[];
  for(let i=0;i<76000;i++){
    const core=i>=69000,inner=i>=55000;
    const band=inner ? 0 : Math.floor(rand()*24);
    const radius=core ? .023*Math.exp(2.46*rand()) : Math.sqrt(2*band+.004+.992*rand());
    const theta=rand()*Math.PI*2;
    const rate=core?radius*1.8:inner?.84:1;
    const front=(radius-.15)/6.7;
    const when=core ? 1.12+Math.log(.28/radius)*.42+rand()*.52
      : inner ? front+rand()*1.64
      : i%12===0 ? front*.61+rand()*.27-.08 : front+rand()*.41;
    sites.push(Math.cos(theta)*radius,Math.sin(theta)*radius,when,rate);
    styles.push(rand(),rand(),rand(),rand());
  }
  mesh.setAttribute('site',new T.InstancedBufferAttribute(new Float32Array(sites),4));
  mesh.setAttribute('style',new T.InstancedBufferAttribute(new Float32Array(styles),4));
  mesh.instanceCount=sites.length/4;
  return mesh;
}

function Rains({sec}:{sec:number}){
  const geometry=useMemo(makeRain,[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} frustumCulled={false} renderOrder={8}>
    <shaderMaterial transparent depthWrite={false} blending={T.AdditiveBlending} side={T.DoubleSide} forceSinglePass
      uniforms={{time:{value:sec},ring:{value:endRingRadius},plane:{value:cy}}}
      vertexShader={/* glsl */`
        attribute vec4 site,style;
        uniform float time,ring,plane;
        varying vec2 local;
        varying vec3 hue;
        varying float power;
        void main(){
          float t=time-site.z;
          gl_Position=vec4(2.,2.,2.,1.);
          if(t<-.163 || t>.046) return;
          float speed=site.w*(16.+12.*style.w);
          float gain=smoothstep(-.163,-.101,t)*(1.-smoothstep(.001,.046,t));
          float travelled=max(0.,-t)*speed;
          float lengthWorld=min(.47*cameraPosition.y/ring,speed*(.012+.031*style.x*style.x)*gain);
          vec2 radial=normalize(site.xy);
          vec2 lateral=vec2(.076,-.17)+radial*(.08+.18*style.z)+vec2(-radial.y,radial.x)*(.23*style.w-.115);
          vec3 axis=vec3(lateral.x,1.,lateral.y);
          vec3 base=vec3(site.x*ring,plane,site.y*ring);
          vec3 head=(viewMatrix*vec4(base+travelled*ring*axis,1.)).xyz;
          vec3 tail=(viewMatrix*vec4(base+(travelled+lengthWorld)*ring*axis,1.)).xyz;
          float cutoff=.14*cameraPosition.y;
          if(max(head.z,tail.z)>-cutoff) return;
          vec2 delta=tail.xy*head.z-head.xy*tail.z;
          vec2 normal=vec2(-delta.y,delta.x)/max(.001,length(delta));
          vec3 p=mix(head,tail,position.y);
          float wide=.74+.76*style.z;
          float radiusPx=wide*(1.+.83*pow(style.w,5.));
          p.xy+=normal*position.x*radiusPx*(-p.z)/(360.*projectionMatrix[1][1]);
          power=gain*(.59+.44*style.y)*smoothstep(cutoff,cutoff*2.4,-tail.z);
          power*=1.-smoothstep(2.17,2.66,time);
          hue=mix(vec3(.24,.72,2.1),vec3(2.06,1.19,.33),step(.29,style.y));
          local=position.xy;
          gl_Position=projectionMatrix*vec4(p,1.);
        }`}
      fragmentShader={/* glsl */`
        varying vec2 local;
        varying vec3 hue;
        varying float power;
        void main(){
          float k=clamp(1.-local.y,0.,1.);
          float edge=exp(-3.*local.x*local.x);
          gl_FragColor=vec4(hue+vec3(.95,.86,.68)*pow(k,9.),edge*k*k*power);
        }`}/>
  </mesh>;
}

export function EndOrbit({sec}:{sec:number}){
  const local=toIsland(sec);
  return <Purge realm="end" sec={local}>
    {local<0&&<Horizon sec={sec}/>}
    {sec<2.66&&<Rains sec={sec}/>}
  </Purge>;
}
