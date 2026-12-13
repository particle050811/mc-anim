import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { png } from '@engine/model/贴图.ts';
import farField from 'asset:贴图/天陨/末地分布外圈';
import nearField from 'asset:贴图/天陨/末地分布内圈';
import { mulberry32 } from '@engine/core/数学.ts';
import { infectionPattern } from '../../场/1-天陨/菌床.ts';
import { endCoast, islandCoverage } from '../../场/1-天陨/岛影.ts';
import { endPopulation } from '../../场/1-天陨/末地规模.ts';
import { endMask, coastNormal, ringColonies } from '../../场/1-天陨/末地菌落.ts';
import { CrossingDragon } from '../../场/1-天陨/邪狱龙过箭.tsx';
import { Purge } from '../../场/1-天陨/清场.tsx';
import { endRingRadius, locations } from '../../场/1-天陨/地形.ts';
import { scars } from '../../场/1-天陨/地壳.ts';
import { space } from '../../场/1-天陨/星幕.tsx';
import { Inbound } from './入岛星雨.tsx';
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
uniform sampler2D coast, nearMap, farMap,ringStain;
${coastNormal}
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
  // 远岛快速穿过像素时，同时采样较宽的面积。中心主岛、外缘空环和近处真实方块始终按原图出。
  float retreat=smoothstep(1.86,2.16,time)*(1.-smoothstep(2.36,2.74,time));
  float scatter=retreat*smoothstep(980.,3100.,metres)*(1.-survey);
  float innerSoft=texture2D(nearMap,world/32768.+.5,1.62).r;
  float distantSoft=texture2D(farMap,world/131072.+.5,1.62).r;
  float wide=mix(innerSoft,distantSoft,smoothstep(12800.,16200.,areaLimit));
  wide=mix(wide,density,smoothstep(49300.,64900.,areaLimit));
  float area=mix(density,mix(observed,wide,scatter*.56),local);
  float macro=smoothstep(72.,920.,nominal);
  float front=.15+6.7*time;
  float spent=1.-smoothstep(front-.49,front+.16,radius+.14*ridge);
  float rim=exp(-abs(radius-front+.087*ridge)*14.);
  float flare=exp(-abs(radius-front+.28*ridge)*3.3);
  // 岛带的底色来自未断裂的组织，波前扫过时只有筋络炽亮。烧蚀以后依然留有深红表皮。
  float vein=1.-smoothstep(.015,.096,abs(ridge+.21*(regional-.5)));
  float wound=smoothstep(-.28,.52,ridge+.46*(regional-.5)+.13*(grain-.5));
  vec3 farStone=mix(vec3(.094,.002,.015),vec3(.57,.023,.041),wound);
  farStone*=.83+.22*grain-.19*spent;
  farStone+=vec3(.113,.004,.012)*vein*(.58+.42*grain);
  float clouds=texture2D(ringStain,v/16.+.5).r;
  float fieldSmall=texture2D(ringStain,world/632000.+.293).r;
  float scattered=mix(fieldSmall,clouds,smoothstep(220.,1460.,nominal));
  float infected=smoothstep(.408,.592,scattered);
  // 把每束亚像素的着地余辉落在同一块染区；波前扫过后仍有大片温差，避免整圈同时熄灭。
  float delay=time-(radius-.15)/6.7;
  float landingGlow=smoothstep(-.11,.28,delay)*(1.-smoothstep(.35,1.56,delay));
  vec3 native=vec3(.114,.112,.073)*(.79+.71*ridge+.37*grain);
  farStone=mix(native,farStone*1.25,infected);
  farStone+=landingGlow*infected*vec3(.36,.205,.095)*(.18+.72*grain);
  farStone+=vec3(.37,1.31,2.37)*(rim*(.55+.87*grain)+flare*.125)*(.74+ridge);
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
  vec3 crust=mix(vec3(.119,.006,.019),vec3(.347,.021,.039),smoothstep(.14,.83,growth.z));
  vec3 island=mix(mix(crust,rock,.054*chorus),tissue,.86*red)*(.68+.32*smoothstep(1.97,2.79,time));
  vec3 archipelago=mix(vec3(.123,.003,.021),vec3(.327,.012,.029),basins);
  archipelago+=vec3(.17,.021,.037)*max(0.,ridge);
  archipelago=mix(archipelago,vec3(.154,.041,.053),smoothstep(.67,.88,shelf)*.42);
  float mid=smoothstep(.418,.582,texture2D(ringStain,world/49600.+.716).r);
  float hit=mix(mid,landInfection(bed),1.-smoothstep(1200.,1740.,max(abs(bed.x),abs(bed.y))));
  vec3 bareArch=mix(vec3(.108,.094,.091),vec3(.244,.211,.156),basins);
  archipelago=mix(bareArch,archipelago,mix(mid,infected,smoothstep(60.,540.,nominal)));
  island=mix(rock*(.54+.46*smoothstep(1.97,2.79,time)),island,hit);
  vec3 color=mix(mix(archipelago,island,smoothstep(1.61,2.47,time)),farStone,macro);
  float horizon=exp(-abs(ray.y+.035)*5.);
  vec3 abyss=vec3(.015,.003,.033)+.24*cosmos(ray)+horizon*vec3(.11,.028,.156);
  abyss=mix(abyss,vec3(.012,.009,.023),macro*.75);
  vec3 pigment=mix(abyss,color,area*land);
  vec3 wash=mix(abyss,vec3(.238,.012,.022),min(.52,density));
  pigment=mix(pigment,wash,.22*scatter*land);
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
    return {infection:endMask(),stain:endMask(true),coast:map,near:sampleMap(nearField),far:sampleMap(farField)};
  },[]);
  useEffect(()=>()=>Object.values(texture).forEach(m=>m.dispose()),[texture]);
  const {x,y,width,height,step}=endCoast;
  const marks=useMemo(()=>scars('end').map(s=>new T.Vector3(s.x,s.z,s.r)),[]);
  return <mesh frustumCulled={false} renderOrder={-90}>
    <planeGeometry args={[2,2]}/>
    <shaderMaterial transparent depthWrite={false} depthTest={false} vertexShader={earthward} fragmentShader={atlas}
      uniforms={{
        infectionExtent:{value:texture.infection},ringStain:{value:texture.stain},coast:{value:texture.coast},nearMap:{value:texture.near},farMap:{value:texture.far},region:{value:new T.Vector4(x,y,width*step,height*step)},origin:{value:new T.Vector2(cx,cz)},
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
  const {bytes,w,h,portion}=ringColonies();
  const stats=endPopulation(png(farField).px,portion);
  // 在首镜可见的前 32 道陆带按寄染面积逐格分摊。岛外的世界保留全维度面积统计，不提交视锥外的几千道环。
  const domain=32*Math.PI*endRingRadius**2, logical=Math.ceil(domain*stats.perBelt);
  const boxes:number[]=[];
  for(let k=0;k<bytes.length;k++){
    if(bytes[k]<128)continue;
    const east=(k%w+.5)*16/w-8,south=(Math.floor(k/w)+.5)*16/h-8;
    const b=east*east+south*south;
    if(b<64&&Math.floor(b)%2===0)boxes.push(k);
  }
  // 同一箭簇内的轨迹随空间尺度分裂。主岛带逐支显示，外侧在同一像素的 6 至 14 支共用射线和能量。
  const echoes=scars('end').map(s=>s.at-scars('end')[0].at);
  const weight=logical/boxes.length;
  const group=(k:number)=> {
    const u=(k%w+.5)*16/w-8,v=(Math.floor(k/w)+.5)*16/h-8;
    return u*u+v*v<1?1:u*u+v*v<9?6:14;
  };
  const amount=(i:number)=>Math.round((i+1)*weight)-Math.round(i*weight);
  const count=boxes.reduce((n,k,i)=>n+Math.ceil(amount(i)/group(k)),0);
  const sites=new Float32Array(count*4),styles=new Float32Array(count*4),ranks=new Float32Array(count),fluence=new Float32Array(count);
  let index=0;
  for(let i=0;i<boxes.length;i++){
    const k=boxes[i],x=k%w,z=Math.floor(k/w);
    for(let left=amount(i);left>0;left-=group(k)){
      let east=0,south=0,b=0;
      do{
        east=(x+rand())*16/w-8;
        south=(z+rand())*16/h-8;
        b=east*east+south*south;
      }while(b>=64||Math.floor(b)%2!==0);
      const radius=Math.sqrt(b);
      const cluster=rand()<.47?0:Math.floor(1+rand()*5);
      const front=(radius-.15)/6.7;
      const when=front+echoes[cluster]+.067*Math.sin(2*Math.atan2(south,east)+.97*cluster)+rand()*(cluster===0?.37:.28);
      const inner=radius<.85,near=radius<.28;
      const local=near?1.12+Math.log(.28/Math.max(.001,radius))*.342+rand()*.52:inner?front+rand()*1.62:when;
      sites.set([east,south,local,near?radius*1.8:inner?.84:cluster?.34+.47*rand():1],index*4);
      styles.set([rand(),rand(),rand(),rand()],index*4);
      ranks[index]=near?0:cluster+1;
      fluence[index++]=Math.min(group(k),left);
    }
  }
  mesh.setAttribute('site',new T.InstancedBufferAttribute(sites,4));
  mesh.setAttribute('style',new T.InstancedBufferAttribute(styles,4));
  mesh.setAttribute('rank',new T.InstancedBufferAttribute(ranks,1));
  mesh.setAttribute('fluence',new T.InstancedBufferAttribute(fluence,1));
  mesh.instanceCount=count;
  mesh.userData={logical,whole:stats.arrows};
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
        attribute float rank,fluence;
        uniform float time,ring,plane;
        varying vec2 local;
        varying vec3 hue;
        varying float power;
        void main(){
          float t=time-site.z;
          gl_Position=vec4(2.,2.,2.,1.);
          if(t<-.163 || t>.046) return;
          float delayed=step(1.5,rank);
          float heightBand=step(4.5,rank);
          float speed=site.w*(16.+12.*style.w)*(1.-delayed*.22+.34*heightBand);
          float gain=smoothstep(-.163,-.101,t)*(1.-smoothstep(.001,.046,t));
          float travelled=max(0.,-t)*speed;
          float lengthWorld=min(.37*cameraPosition.y/ring,speed*(.012+.032*style.x*style.x)*gain);
          lengthWorld*=1.-.38*delayed+.72*heightBand;
          vec2 radial=normalize(site.xy);
          vec2 lateral=vec2(.076,-.17)+radial*(.08+.18*style.z)+vec2(-radial.y,radial.x)*(.23*style.w-.115);
          lateral+=delayed*(vec2(-.19,.26)+heightBand*vec2(.44,-.27));
          vec3 axis=vec3(lateral.x,1.,lateral.y);
          vec3 base=vec3(site.x*ring,plane,site.y*ring);
          vec3 head=(viewMatrix*vec4(base+travelled*ring*axis,1.)).xyz;
          vec3 tail=(viewMatrix*vec4(base+(travelled+lengthWorld)*ring*axis,1.)).xyz;
          float cutoff=.14*cameraPosition.y;
          if(max(head.z,tail.z)>-cutoff) return;
          vec2 delta=tail.xy*head.z-head.xy*tail.z;
          vec2 normal=vec2(-delta.y,delta.x)/max(.001,length(delta));
          vec3 p=mix(head,tail,position.y);
          float wide=(.74+.76*style.z)*(1.-.17*delayed+.35*heightBand);
          float packet=sqrt(fluence/14.);
          float radiusPx=wide*(.25+.23*packet+.62*pow(style.w,11.));
          p.xy+=normal*position.x*radiusPx*(-p.z)/(360.*projectionMatrix[1][1]);
          power=gain*(.33+.30*style.y)*(.48+.53*packet)*(.73+1.54*pow(style.w,7.))*smoothstep(cutoff,cutoff*2.4,-tail.z);
          power*=1.-smoothstep(2.37,2.84,time);
          power*=mix(.43,1.,smoothstep(.0,.65,length(site.xy)));
          power*=mix(1.,.67,smoothstep(2.3,5.3,length(site.xy)));
          hue=mix(vec3(.24,.72,2.1),vec3(2.06,1.19,.33),step(.29,style.y));
          hue=mix(hue,mix(vec3(.51,.46,2.63),vec3(.22,1.48,2.55),heightBand),delayed);
          power*=1.-.17*delayed+.24*heightBand;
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
    <CrossingDragon sec={local}/>
    {local<0&&<Horizon sec={sec}/>}
    {sec<2.84&&<Rains sec={sec}/>}
    {local> -2.28&&local< -.19&&<Inbound sec={local}/>}
  </Purge>;
}
