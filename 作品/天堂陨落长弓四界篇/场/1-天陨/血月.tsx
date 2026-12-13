// 三维坐标沿用星幕。月心在原点，面向 +Z，半边长为 0.82。秒数以「击穿血月」段头为零。
// 母体先沿立方体表面分区，每块的外壳、筋脉、骨刺共用自转中心。主裂缝跑完后才甩开整块，再剥落细屑。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { lerp, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { threeToScene, type V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Arrow, ARROW, heavenLength } from './星冠箭.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { InvertFlash } from '@库/特效/反色帧.tsx';
import { moonInk } from './月爆反色.ts';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { CelestialField } from './天空星图.tsx';
import { Stage, Lens, space } from './星幕.tsx';
import { Eclipse, StarCut } from './全食.tsx';
import { Ascent, launchShare } from './穿云.tsx';
import { escapeAge, flight, launchScale, orbitAt } from './轨道.ts';
import { moonSide, satellite, satelliteTilt,
  spaceCut as cut, rupture, contact, viewTilt, target,
  shockTurn, coreAxis } from './天体.ts';
import { lunarAttitude, novaLens as strikeLens } from './月爆机位.ts';
import { ascentClock, jumpSec } from './高空时标.ts';
import { LunarTrail, lunarReflection, lunarUniforms } from './近月光迹.tsx';
import { plateCount, shellModel } from './月壳格.ts';
import { plateRelease } from './月壳动力.ts';
import { shellTransform, useShell } from './月壳残骸.tsx';
import { StarShower } from './散星.tsx';
import { png } from '@engine/model/贴图.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import malignant from 'asset:贴图/天陨/malignant_flesh';
import tendon from 'asset:贴图/天陨/fibrous_flesh';
import { Supernova, burstUniforms, burstLight, impactGlows, addEarlyChips, earlyChipCount } from './星爆.tsx';

const tau = Math.PI * 2;
const { sin, cos, exp } = Math;
const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const pearl: Rgb = [1, .94, .74];
const ice: Rgb = [.20, .91, 1];
const blue: Rgb = [.055, .29, 1];
const gold: Rgb = [1, .37, .055];

const crustVertex = /* glsl */ `
${shellTransform}
attribute vec4 relief;
attribute vec3 motion;
uniform float sec, age, crimson, closeView, splinter, drill;
uniform vec2 fieldScale;
uniform vec3 entryPoint;
uniform highp sampler3D slopeMap, toneMap;
varying vec3 fault;
varying vec3 lit, tissuePoint;
varying vec4 moisture;
varying vec2 tileUV;
varying float variant, thermal;
${burstLight}
${lunarReflection}

void main(){
  vec4 initial,moving,rotation;
  readShell(initial,moving,rotation);
  vec3 r=rest.xyz;
  float coreDistance=length(r-vec3(0.,0.,.69));
  float pulse=pow(max(0.,.5+.5*cos(sec*7.38-coreDistance*5.6)),6.);
  float pre=smoothstep(-.37,-.07,age)*(1.-smoothstep(.0,.1,age));
  float elapsed=age-initial.w;
  float live=1.-smoothstep(-.008,.266,elapsed);
  vec3 tilt=normalize(vec3(.369,.241,.896));
  vec3 n=turn(orientation,normal);
  vec3 local=turn(orientation,position*extent)*(1.+.109*pulse*tissue.w*live);

  // 同一格角只采一处坡度，台阶上缘下沉、下缘抬起。入射轴上的接触柱不能挪动。
  vec3 base=rest.xyz+local;
  float seam=motion.x,fork=strata.z,shade=relief.z;
  vec3 tissueTint=tissue.rgb;
  float lipHeat=0.;
  if(closeView>.5&&strata.x>.0){
    vec3 delta=rest.xyz-entryPoint;
    float reach=dot(delta,waveAxis);
    vec3 drop=delta-reach*waveAxis;
    float radius=length(drop);
    float seed=rest.w;
    if(splinter<.5){
      vec3 mapPoint=.5+base*fieldScale.x;
      vec4 packSlope=(texture(slopeMap,mapPoint)*255.-128.)/29.;
      vec4 sharedTone=texture(toneMap,mapPoint);
      vec3 slope=packSlope.xyz;
      float size=dot(slope,slope);
      vec3 average=slope*inversesqrt(max(size,.001));
      float visible=smoothstep(.04,1.,size);
      float joined=smoothstep(.026,.082,length(base.xy));
      vec3 warp=sin(base.zxy*79.+base.yzx*41.+1.36*sin(base*93.));
      local+=fieldScale.y*joined*(.119*packSlope.w*average+.112*warp);
      n=normalize(mix(n,average,.84*visible)+.074*warp);
      float pigment=mix(tissue.r,.5*sharedTone.x,.81);
      tissueTint+=vec3(1.,.033,.093)*(pigment-tissue.r);
      shade=mix(shade,sharedTone.w,.82);
      seam=mix(seam,sharedTone.y,.92);
      fork=mix(fork,sharedTone.z,.78);
    }else{
      // 从同一母块的压力到达时刻起算。薄片先翻，深层炭屑在回压波经过时才被剥离。
      float deep=smoothstep(.17,.78,strata.x);
      float delay=.039+.142*seed+deep*(.127+.13*plate.y);
      float life=max(0.,elapsed-delay);
      vec3 axis=normalize(vec3(sin(seed*83.),cos(seed*43.),.57+sin(seed*31.+.34)));
      float spin=life*(3.4+6.6*seed);
      vec4 roll=vec4(axis*sin(spin),cos(spin));
      float show=smoothstep(.0,.026,life)*(1.-smoothstep(.72+seed*.33,1.22+seed*.42,life));
      float peel=life*(1.-exp(-life*12.));
      vec3 slip=normalize(axis+.77*normalize(rest.xyz));
      r+=peel*(.11+.43*seed)*slip;
      local=turn(roll,local*vec3(.52,.21,.37))*show*(.46+.79*seed);
      n=turn(roll,n);
    }
    if(drill>0.&&radius<.144){
      float reached=smoothstep(.0,.018,drill)*smoothstep(-.022,.015,drill-reach);
      float edgeRadius=.076+.004*sin(57.*rest.y+42.*rest.x+13.*rest.z);
      float eject=reached*(1.-smoothstep(edgeRadius-.006,edgeRadius+.016,radius));
      local*=1.-eject;
      r+=drop*eject*.35;
      lipHeat=reached*(1.-smoothstep(.005,.028,abs(radius-edgeRadius)))*(1.-smoothstep(.031,.183,elapsed));
    }
  }
  float wave=sec*2.45+motion.z-4.5*motion.y;
  r+=motion.y*live*vec3(.124*cos(wave),.16*sin(wave),.17*sin(wave*.77));
  r.xy+=relief.xy*pulse*(1.-smoothstep(-.06,.10,age));
  // 入射后内层先收缩，回弹波走过之前外缘保持静止。表皮、卷须和内层砖均以原格体积翻转。
  float sink=smoothstep(-.18,-.008,age)*(1.-smoothstep(-.019,.061,elapsed));
  r*=1.+.007*live*sin(sec*7.38)-.023*pre-.074*sink*strata.x;
  vec3 p=moving.xyz+turn(rotation,r+local-initial.xyz);
  n=turn(rotation,n);
  vec3 radial=turn(rotation,normalize(r));
  // 只有斜后方的日冕越过棱线，正面受散射光和孔内生物光照亮。
  vec3 key=normalize(vec3(-.56,.72,.22));
  vec3 face=normalize(.38*radial+.82*n);
  float front=max(0.,dot(face,key));
  vec3 viewDir=normalize(-(modelViewMatrix*vec4(p,1.)).xyz);
  vec3 eyeNormal=normalize(normalMatrix*n);
  float grazing=pow(1.-clamp(dot(eyeNormal,viewDir),0.,1.),3.);
  vec3 halfVec=normalize(normalMatrix*key+viewDir);
  float spec=pow(max(0.,dot(normalize(normalMatrix*face),halfVec)),15.);
  float wrap=smoothstep(-.36,.92,dot(radial,key));
  float thickness=1.-shade;
  float highlight=(.05+.95*wrap)*(.12+.88*thickness);
  float heat=tissue.w*(.29+pulse*1.31);
  float scatterLight=pow(max(0.,dot(radial,normalize(vec3(-.49,.78,-.43)))),2.);
  lit=tissueTint*vec3(.63,1.19,1.16)*(.33+.83*front+.23*wrap+.065*pulse)*(.42+.58*thickness);
  lit+=vec3(.022,.021,.049)*max(0.,n.y*.64-.37*n.x)*thickness;
  // 纤维背光面受银河漫反射，须肢外侧留冷的镜面点，保住边缘的截面。
  float frost=max(0.,dot(n,normalize(vec3(.73,.14,-.95))));
  lit+=vec3(.013,.012,.037)*thickness*frost*frost;
  lit+=vec3(.186,.018,.013)*seam*max(0.,pulse-.36)*shade;
  lit+=vec3(1.32,.033,.006)*heat*(.79+.57*pulse);
  lit+=vec3(.56,.085,.021)*scatterLight*(.25+.72*front)*thickness;
  float damp=relief.w;
  float glint=(.17+.83*damp)*(.025+.29*grazing+.62*spec)*(.06+.94*highlight);
  float haze=smoothstep(.06,1.4,-rest.z+.24*length(rest.xy));
  moisture=vec4(glint,haze,thickness,0.);
  tissuePoint=rest.xyz+local;
  float origin=1.-smoothstep(.072,.34,coreDistance);
  // 入射冷光随箭尖深入而退出，只在内唇朝向射线的一侧留光。中心收缩时，热量沿组织缝反照。
  float impact=smoothstep(-.38,-.28,age)*(1.-smoothstep(-.259,-.128,age));
  lit+=vec3(.104,.53,.79)*origin*impact*pre*(.17+.83*thickness)*(.21+.79*max(.0,n.z));
  float coreLava=smoothstep(-.276,-.042,age)*(1.-smoothstep(.04,.142,age));
  lit+=vec3(1.83,.134,.011)*coreLava*origin*(.039+1.05*seam+.37*fork+tissue.w);
  // 压缩了景深的封面逆光格外强，按表皮起伏补回一盏深红侧光。影片仍使用月壳本身的脉冲。
  if(crimson>0.){
    float veins=seam+.31*fork+1.61*tissue.w;
    lit*=vec3(1.68,.58,.73);
    lit+=vec3(1.63,.028,.004)*crimson*(.042*front*thickness+.49*veins+.11*damp);
    lit+=vec3(.95,.063,.004)*crimson*(.21*front+.26*grazing)*tissue.r;
  }

  // 碰撞面开裂并向背面传播。朝内的热壁比背向核心的厚壳亮，翻转后可见同一块的冷面。
  float path=acos(clamp(normalize(r).z,-1.,1.));
  float arrival=age-.059*path+.008*sin(r.x*11.+r.y*6.);
  float crack=seam*smoothstep(-.049,.009,arrival);
  float branch=fork*smoothstep(.002,.064,arrival);
  float tear=(crack+.55*branch)*(1.-smoothstep(.054,.236,arrival));
  float flash=smoothstep(-.016,.018,age)*(1.-smoothstep(.046,.18,age));
  lit+=vec3(.35,.074,.012)*flash/(.69+4.*coreDistance);
  vec3 birthGlow=vec3(2.51,.84,.182)*tear*(1.-.51*smoothstep(.034,.157,age));
  fault=vec3(0.);
  if(closeView>.5)fault=birthGlow;
  else lit+=birthGlow;
  float traveled=elapsed-.052*(length(rest.xyz)-length(initial.xyz));
  float slab=smoothstep(-.004,.15,traveled);
  float inward=max(0.,dot(n,-normalize(p)));
  float wall=max(0.,dot(n,-radial));
  float stone=smoothstep(.13,.97,strata.x);
  float grain=.47+.21*sin(r.x*31.+2.1*cos(r.y*18.))+.18*cos(r.z*47.+r.y*17.)+.23*rest.w;
  float fire=stone*(.33+.67*wall)*(.36+.64*smoothstep(.27,.92,grain));
  float warmth=moving.w;
  float hotShare=smoothstep(.17,.82,warmth);
  float edge=pow(max(0.,1.-abs(dot(n,tilt))),5.);
  vec3 basalt=vec3(.014,.005,.009)*(.41+grain)+vec3(.034,.031,.066)*max(0.,dot(n,key));
  basalt+=vec3(.28,.077,.036)*frost*frost*(.36+.64*grain)+tissueTint*.24;
  basalt+=vec3(.71,.139,.021)*warmth*inward*(.36+.55*grain);
  basalt+=vec3(.27,.045,.008)*warmth*edge*(.17+.49*inward);
  basalt+=mix(vec3(1.14,.17,.013),vec3(2.26,.51,.054),hotShare)*warmth*(fire+.27*seam*grain);
  float scorch=origin*smoothstep(-.37,-.21,age)*(1.-smoothstep(-.045,.02,age));
  lit=mix(lit,basalt,max(.88*scorch,slab));
  fault*=1.-max(.88*scorch,slab);
  lit+=vec3(.86,.185,.041)*lipHeat;
  lit+=arrowReflection(p,n,thickness,relief.w);
  // 右壁吃星空冷色反照，顶面接日冕暖光。棱边转向与方格法向保持一致。
  float flank=smoothstep(.72,.94,radial.x)*(1.-smoothstep(.0,.154,age));
  float sideLight=max(.0,n.x)*(.21+.54*grain+.25*thickness);
  lit=mix(lit,lit*vec3(.54,.68,.87)+vec3(.025,.033,.086)*sideLight,flank);
  lit+=vec3(.143,.036,.012)*max(.0,n.y)*smoothstep(.68,.93,radial.y)*live*(.3+.7*grain);
  if(age>0.) {
    float breakout=smoothstep(-.016,.009,traveled)*(1.-smoothstep(.019,.103,traveled));
    float scar=(seam+.34*fork)*(.67+.33*grain);
    vec3 breakoutLight=mix(vec3(1.34,.19,.041),vec3(3.1,1.06,.21),hotShare)*breakout;
    lit+=breakoutLight*(.017+scar+.23*fire);
    if(closeView>.5){
      lit-=breakoutLight*scar;
      fault+=breakoutLight*scar;
    }
    lit+=scatteredLight(p,n,age)*(.11+.8*slab)*(.37+.39*grain)*(.54+.46*hotShare);
  }
  // 一整面岩壳不能同时烧成金色。暗面保留紫红肌理，断口最亮处沿热层向外缩窄。
  float dark=slab*(1.-hotShare)*(.82-.48*fire);
  lit=lit*(1.-.37*dark)+vec3(.022,.024,.071)*dark*(.29+.71*front);
  thermal=(fire+.19*inward)*warmth*slab;
  moisture.w=max(slab,scorch);
  tileUV=uv;
  variant=rest.w;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const crustPixel = /* glsl */ `
varying vec3 lit, tissuePoint;
varying vec4 moisture;
varying vec2 tileUV;
varying float variant,thermal;
uniform sampler2D skinTex,cordTex;
uniform float exposureAge,closeView;
uniform sampler2D grainMap;
varying vec3 fault;
void main(){
  vec2 d=min(tileUV,1.-tileUV);
  float rim=1.-smoothstep(.0,.095,min(d.x,d.y));
  float fade=1.-smoothstep(.045,.34,fwidth(tileUV.x)+fwidth(tileUV.y));
  vec3 skin=texture2D(skinTex,tileUV).rgb;
  vec3 cord=texture2D(cordTex,vec2(1.-tileUV.y,tileUV.x)).rgb;
  float cell=sin(dot(tissuePoint,vec3(16.1,11.,9.))+1.7*cos(tissuePoint.y*17.));
  vec3 pore=mix(skin,cord,smoothstep(.1,.97,cell)*.69);
  float grain=clamp(.14+1.73*pore.r+1.01*pore.g,0.,1.);
  float rough=mix(.51,grain,fade);
  vec3 c=lit*(.53+.85*rough+.12*cell-rim*(.19+.18*thermal)*fade);

  if(closeView>.5){
    // 纹理锚在裂开前的三维组织上。两组斜向采样打断贴图周期，缩小时自动取均值。
    vec3 p=tissuePoint;
    vec2 uvA=p.xy+vec2(.43,-.67)*p.z;
    vec2 uvB=vec2(.73*p.y-.49*p.x+p.z,.56*p.z-.78*p.x-.51*p.y);
    vec4 ridge=texture2D(grainMap,uvA*.30)-.5;
    vec4 seams=texture2D(grainMap,uvB*.84+ridge.xy*.009)-.5;
    vec4 dust=texture2D(grainMap,uvA*3.23+seams.zw*.006)-.5;
    float dent=.49*ridge.x+.34*seams.r+.17*dust.y;
    float fine=.38*ridge.z+.42*seams.g+.20*dust.x;
    // 保留两张原生组织贴图，消掉每格一圈的黑框；高频处让细纹和裂隙接替大格的明暗。
    float fiber=clamp(.53+1.21*dent+.62*fine,0.,1.);
    rough=mix(rough,fiber,.77);
    float cutA=abs(ridge.y+.46*seams.x+.16*dust.x);
    float cutB=abs(seams.z+.24*dust.w);
    float line=(1.-smoothstep(.016,.088,cutA))*(.78+.41*seams.w);
    float branch=(1.-smoothstep(.012,.067,cutB))*smoothstep(.03,.3,abs(ridge.w));
    float ridges=.86*line+.53*branch;
    float cloud=.5+.5*cell;
    c=lit*(.57+.83*rough+.11*cell-.29*ridges);
    c+=vec3(.052,.012,.017)*fine*moisture.z*(1.-moisture.w)*cloud;
    // 相同的热量集中在细裂隙，亮线之间留出可读的暗岩。次缝滞后于主缝。
    float split=.29+.37*rough+2.43*line+1.28*branch;
    c+=fault*split;
    c+=vec3(.33,.056,.008)*thermal*(.42*line+.68*branch);
  }
  c+=vec3(.023,.012,.007)*rough*moisture.z*(1.-moisture.w)*smoothstep(.63,.9,rough);
  c=mix(c,vec3(.017,.003,.011)+c*vec3(.36,.58,1.),
    .38*max(0.,cell)*(1.-moisture.w)*moisture.z);
  c+=vec3(1.18,.87,.91)*moisture.x*(.039+2.13*rough*rough)*(.46+.54*variant)*(1.-moisture.w);
  c=mix(c,vec3(.035,.0083,.013),moisture.y*.47*(1.-moisture.w));
  c+=vec3(.57,.045,.004)*thermal*fade*smoothstep(.78,.95,grain);
  // 最后一次掠镜按银河的曝光下降，保留真实几何和深度，交给星图。
  c*=1.-smoothstep(2.09,2.457,exposureAge);
  gl_FragColor=vec4(c,1.);
}`;

const moonPlane=/* glsl */ `
varying vec3 pt,n;
void main(){
  pt=position*2.;
  n=normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const moonRock=space+/* glsl */ `
varying vec3 pt,n;
void main(){
  vec3 p=floor(pt*16.+.5)/16.;
  float f=field((p.xy+p.z*vec2(.37,-.5))*5.6+3.7);
  float stone=.357+.077*floor(f*5.)-.169*step(f,.32);
  float sun=.12+.86*max(n.y,0.)+.87*max(-n.x,0.)+.58*max(0.,n.z);
  gl_FragColor=vec4(vec3(.69,.79,.91)*stone*sun,1.);
}`;

export function LivingMoon({sec,crimson=0}:{sec:number;crimson?:number}) {
  const age=sec-rupture;
  const {geometry,poses}=useShell(age);
  // 只在近月镜头重建共有的格角。两倍宽的内壳参与同一份占据表，缝隙和洞壁也有连续法线。
  // 保留原三层板块编号与转轴，变形只作用在静止壳的角点，不能在翻转中沿世界坐标滑动。
  const close=crimson===0&&sec>=cut;
  const surface=useMemo(()=>{
    if(!close)return null;
    const {count,attributes:a}=shellModel();
    const side=74,plane=side*side,width=plane*side,step=moonSide/60;
    const occupied=new Uint8Array(width);
    const slopes=new Int8Array(width*4);
    const values=new Float32Array(width*4);
    const splits:number[]=[];
    const random=mulberry32(517854);
    for(let i=0;i<count;i++){
      const layer=a.strata.array[i*3];
      if(layer===0)continue; // 经脉和卷须保留独立的生长方向。
      const stride=layer>.2?2:1;
      const lower=(axis:number)=>Math.round(a.rest.array[4*i+axis]/step-(stride-1)*.5)+side/2-1;
      const origin=lower(0)+side*lower(1)+plane*lower(2);
      if(a.motion.array[3*i]>.43&&random()<(stride===2?.39:.117))splits.push(i,i);
      for(let z=0;z<stride;z++)for(let y=0;y<stride;y++)for(let x=0;x<stride;x++){
        const slot=origin+x+side*y+plane*z;
        if(occupied[slot])continue;
        occupied[slot]=1;
        for(let dz=0;dz<=1;dz++)for(let dy=0;dy<=1;dy++)for(let dx=0;dx<=1;dx++){
          const c=(slot+dx+dy*side+dz*plane)*4;
          slopes[c]+=2*dx-1;
          slopes[c+1]+=2*dy-1;
          slopes[c+2]+=2*dz-1;
          slopes[c+3]++;
          values[c]+=2*a.tissue.array[4*i];
          values[c+1]+=a.motion.array[3*i];
          values[c+2]+=a.strata.array[3*i+2];
          values[c+3]+=a.relief.array[4*i+2];
        }
      }
    }
    const normals=new Uint8Array(width*4),tints=new Uint8Array(width*4);
    for(let i=0;i<values.length;i+=4){
      const weight=slopes[i+3];
      for(let j=0;j<4;j++){
        normals[i+j]=128+29*(slopes[i+j]-(j===3&&weight?4:0));
        tints[i+j]=Math.min(255,Math.round(255*values[i+j]/Math.max(1,weight)));
      }
    }
    const volume=(array:Uint8Array)=>{
      const tex=new T.Data3DTexture(array,side,side,side);
      tex.minFilter=tex.magFilter=T.LinearFilter;
      tex.needsUpdate=true;
      return tex;
    };
    const slopeMap=volume(normals),toneMap=volume(tints);
    const grains=new Uint8Array(128*128*4);
    for(let i=0;i<grains.length;i++)grains[i]=Math.floor(256*random());
    const grainMap=new T.DataTexture(grains,128,128);
    grainMap.wrapS=grainMap.wrapT=T.RepeatWrapping;
    grainMap.magFilter=T.LinearFilter;
    grainMap.minFilter=T.LinearMipmapLinearFilter;
    grainMap.generateMipmaps=true;
    grainMap.needsUpdate=true;

    // 沿既有板块接缝各剥出两片薄层，沿用母片的三维姿态表和深度测试。
    const base=new T.BoxGeometry();
    const flakes=new T.InstancedBufferGeometry();
    flakes.setIndex(base.index);
    for(const [name,attr] of Object.entries(base.attributes))flakes.setAttribute(name,attr);
    for(const [name,{array,width}] of Object.entries(a)){
      const data=new Float32Array(splits.length*width);
      splits.forEach((parent,index)=>{
        for(let j=0;j<width;j++)data[index*width+j]=array[parent*width+j];
        if(name==='rest')data[index*width+3]=random();
      });
      flakes.setAttribute(name,new T.InstancedBufferAttribute(data,width));
    }
    flakes.instanceCount=splits.length;
    return {slopeMap,toneMap,grainMap,flakes,side,step,dispose:()=>{
      flakes.dispose();base.dispose();slopeMap.dispose();toneMap.dispose();grainMap.dispose();
    }};
  },[close]);
  useEffect(()=>()=>surface?.dispose(),[surface]);
  // drill 随贯穿光芯在 lunarUniforms 中给出，孔深与光头共用一个物理时钟。
  const bore=target.clone().applyQuaternion(viewTilt.clone().invert());
  const attitude=lunarAttitude(sec);
  const turn=attitude.clone().multiply(viewTilt.clone().invert());
  const light=lunarUniforms(sec);
  // 冷反射使用当前月壳的局部入射向量，不能在转动时随表面滑离实际箭尖。
  if(light.lunarIncident.value.w>0){
    const inverse=attitude.clone().invert().multiply(viewTilt);
    const v=light.lunarIncident.value;
    const point=vec(v.x,v.y,v.z).applyQuaternion(inverse);
    v.set(point.x,point.y,point.z,v.w);
    light.lunarBeam.value.applyQuaternion(inverse);
  }
  const uniforms={sec:{value:sec},age:{value:age},crimson:{value:crimson},poses:{value:poses},...light,exposureAge:{value:age},...burstUniforms(age),
    closeView:{value:surface?1:0},splinter:{value:0},entryPoint:{value:bore},
    fieldScale:{value:surface?new T.Vector2(1/(surface.step*surface.side),surface.step):new T.Vector2()},
    slopeMap:{value:surface?.slopeMap??null},toneMap:{value:surface?.toneMap??null},grainMap:{value:surface?.grainMap??null},
    skinTex:{value:entityTexture(png(malignant))},cordTex:{value:entityTexture(png(tendon))}};
  return <group>
    <mesh position={satellite} rotation={satelliteTilt}>
      <boxGeometry args={[moonSide,moonSide,moonSide]}/>
      <shaderMaterial vertexShader={moonPlane} fragmentShader={moonRock}/>
    </mesh>
    <group quaternion={turn}><Eclipse sec={sec} age={age}/></group>
    <mesh geometry={geometry} quaternion={attitude} frustumCulled={false}>
      <shaderMaterial vertexShader={crustVertex} fragmentShader={crustPixel} uniforms={uniforms}/>
    </mesh>
    {surface&&age>.06&&age<2.33&&
      <mesh geometry={surface.flakes} quaternion={attitude} frustumCulled={false}>
        <shaderMaterial vertexShader={crustVertex} fragmentShader={crustPixel} uniforms={{...uniforms,splinter:{value:1}}}/>
      </mesh>}
  </group>;
}


// 主箭和尾迹共用一个局部系，箭尖在原点。光片按视深估宽，需要手动乘模型缩放。
// 穿云沿用离弦时的尖端、长度和滚转补偿。切入月心坐标后，实体投影不到一像素，由同一尖端的光片接续。
function Comet({sec,tip,dir,scale,wakeLimit=4}:{sec:number;tip:T.Vector3;dir:T.Vector3;scale:number;wakeLimit?:number}) {
  if(sec>=cut)return <LunarTrail sec={sec}/>;
  const roll = new T.Quaternion().setFromUnitVectors(vec(1,0,0),dir);
  const g: GlowItem[] = [];
  const wake=Math.min(wakeLimit,3.5);
  const age=sec-contact;
  const entry=launchShare(sec);
  const travel=(1-entry)*(1-smoothstep(0,.34,age));
  const line=(a:V3,b:V3,w:number,color:Rgb,alpha:number,hot=0)=>{
    g.push({a,b,w:scale*w,color,alpha:alpha*travel,hot});
  };
  line([-.19,0,0],[-.77,0,0],.13,blue,.27);
  line([-.005,0,0],[-.62,0,0],.042,ice,1.12,.67);
  const tail:V3=[-wake,0,0];
  line([-.65,0,0],tail,.14,blue,.48);
  line([-.67,0,0],tail,.054,ice,1.17,.36);
  line([-.88,0,0],tail,.015,pearl,3.16,.84);
  // 只延伸离地后主光芯的细尾。沿实际飞过的长度回采，分段避开近裁面，穿云的宽光仍由原镜头接手。
  const ageSinceLaunch=sec+escapeAge;
  const reach=(flight(ageSinceLaunch)-flight(Math.max(0,ageSinceLaunch-1.12)))/scale;
  for(let back=Math.max(wake,.02);back<reach;){
    const next=Math.min(reach,back*1.13);
    const u=(back-wake)/Math.max(.001,reach-wake);
    const fade=(1-smoothstep(.13,1,u))*(1-.75*smoothstep(.56,.75,sec));
    line([-back,0,0],[-next,0,0],.037-.024*u,ice,.68*fade,.19);
    line([-back,0,0],[-next,0,0],.011-.006*u,pearl,1.67*fade,.65);
    back=next;
  }
  g.push({a:[0,0,0],w:.145*scale,color:ice,alpha:.76*travel},
    {a:[0,0,0],w:.047*scale,color:pearl,alpha:4.6*travel,bias:.025*scale});
  for (let arm=0;arm<3;arm++) {
    const helix=(t:number):V3=>{
      const a=sec*9+arm*tau/3+10*t, r=.039+.24*t;
      return [-t*wake,r*cos(a),r*sin(a)];
    };
    for (let j=0;j<44;j++) {
      const t=j/44;
      line(helix(t),helix(t+1/44),.007,arm===1?pearl:ice,(1-t)*.83);
    }
  }
  const rand=mulberry32(517);
  for (let i=0;i<210;i++) {
    const t=mod(rand()+sec*(1.7+rand()*.75),1);
    const a=rand()*tau, r=.034+rand()*(.09+t*.39);
    const y=cos(a)*r,z=sin(a)*r,x=-wake*t;
    line([x,y,z],[x-.031-.22*rand()**3,y*1.07,z*1.07],.002+rand()**3*.008,
      i%7?ice:pearl,1.78*sin(Math.PI*t)**.7);
  }
  // 近镜的轴向光芯保持离弦时的世界宽度。光片半径按世界单位算，只有端点跟着局部缩放换算。
  if(entry>0){
    const mint:Rgb=[.14,1.12,1.68],white:Rgb=[1.52,1.62,1.81];
    const head:V3=[0,0,0],tail:V3=[-launchScale*heavenLength/scale,0,0];
    g.push({a:head,w:.14,color:mint,alpha:.49*entry},{a:head,w:.039,color:white,alpha:1.8*entry},
      {a:tail,b:head,w:.026,color:mint,alpha:.95*entry},{a:tail,b:head,w:.008,color:white,alpha:1.47*entry});
  }
  return <group position={tip} quaternion={roll}>
    {/* 实体保持离弦长度，发光区随离地气流扩展。 */}
    {age<.08 && <group scale={launchScale}>
      <Arrow p={[-ARROW.tipAhead,0,0]} dir={[1,0,0]} spin={146*sec}/>
    </group>}
    <group scale={scale}><GlowQuads items={g} nearFade={[lerp(.24,.26,entry),lerp(.67,.82,entry)]}/></group>
  </group>;
}

const orbitSky=/* glsl */ `
void main(){
  vec3 d=normalize(direction);
  vec2 p=d.xy/(1.55+d.z)*1.7+d.zy*.43;
  vec3 c=cosmos(d)*.027+vec3(.52,.65,.85)*(.43*stars(p*150.,.057)+.88*stars(p*51.,.042));
  float v=dust(d.xy*3.7+d.zy*1.27+2.9);
  c+=vec3(.019,.004,.006)*smoothstep(.38,.86,v)*exp(-abs(d.y-.39*d.x-.05)*4.);
  c+=vec3(.001,.002,.004)*exp(-abs(d.y+.27)*5.);
  float mist=1.-smoothstep(.835,.968,time);
  vec3 thinAir=vec3(.012,.002,.017)+vec3(.091,.004,.017)*exp(-abs(d.y+.5)*5.);
  thinAir+=vec3(.026,.002,.011)*pow(max(0.,-d.z),26.);
  gl_FragColor=vec4(mix(c,thinAir,mist*.92),1.);
}`;

function Strike({sec}:{sec:number}) {
  const t=sec-rupture;
  const lens=strikeLens(sec);
  const {tip,dir,scale}=orbitAt(sec+escapeAge);
  const glows=impactGlows(t);
  return <>
    <Lens {...lens}/>
    {sec<contact && <Transit sec={sec} eye={lens.eye}/>}
    <CelestialField sec={sec} gain={.53}/>
    <LivingMoon sec={sec}/>
    {t>0 && t<1.78 && <Supernova age={t} turn={shockTurn} center={target.clone().lerp(coreAxis,smoothstep(.0,.145,t)).toArray()}/>}
    {sec>=contact && <Ejecta age={t}/>}
    {sec<contact+1.13 && <Comet sec={sec} tip={tip} dir={dir} scale={scale}/>}
    <GlowQuads items={glows} nearFade={[.28,.68]}/>
    {t>0&&<StarShower sec={sec}/>}
    <ShockDistortion drawsScene={false} sec={sec} shocks={[
      {at:threeToScene(target),sec:contact,radius:.71,strength:.86,ringSec:.25,rim:.18,blur:.021},
      {at:threeToScene(target),sec:rupture,radius:3.16,strength:.68,ringSec:.28,sphereFrac:.032,ringFrac:.023,
        rim:.032,rimColor:pearl,blur:.019,blurSec:.073},
      {at:[0,0,0],sec:rupture+.175,radius:4.56,strength:.47,ringSec:.36,sphereFrac:.035,ringFrac:.025,
        rim:.026,rimColor:gold,blur:.009},
    ]}/>
    <InvertFlash state={moonInk(t)} />
  </>;
}

export function EclipseSequence({sec:filmSec}:{sec:number}) {
  const sec=ascentClock(filmSec);
  const jump=filmSec-jumpSec;
  const t=sec-rupture;
  const bloom=.36+(t>=0?.098*exp(-t*12)-.175*smoothstep(.01,.129,t)*(1-smoothstep(.47,.83,t)):0);
  const pulse=(t:number,w:number)=>Math.exp(-(t*t)/(w*w));
  const thrust=-.019*pulse(sec-.42,.27)-.024*pulse(sec-contact+.26,.21)-.009*pulse(sec-rupture-.089,.078)
    -.005*pulse(sec-rupture-.49,.09)-.046*pulse(sec-5.94,.18);
  const entry=launchShare(sec);
  return <Stage optics={{shutter:thrust*(1-entry),falloff:lerp(.47,.51,entry),centre:[.49,.48]}}
    strength={lerp(bloom*(.41+.59*smoothstep(.84,1.25,sec)),.31,entry)}
    exposure={lerp(.81+.19*smoothstep(.84,1.27,sec),1,entry)}>
    <StarCut delta={jump}/>
    {sec>=cut && <>
    <hemisphereLight args={['#ddf6ff','#fea684',1.63]}/>
    <directionalLight color="#c4f7ff" position={[-2,3,1]} intensity={2.35}/>
    </>}
    {sec<cut?<Ascent sec={sec} moons={<LivingMoon sec={sec}/>} sky={orbitSky} comet={props=><Comet {...props} sec={sec}/>}/>:<Strike sec={sec}/>}
  </Stage>;
}

// 星尘保持在世界中。只在越出取景范围时重新分配，拖线长度取决于这帧相机实际掠过的距离。
const orbitEyeZ=strikeLens(cut).eye[2];
function Transit({sec,eye}:{sec:number;eye:V3}) {
  const rand=mulberry32(6317);
  const g:GlowItem[]=[];
  const k=smoothstep(cut,cut+.31,sec)*(1-smoothstep(contact-.69,contact-.19,sec));
  const travel=orbitEyeZ-eye[2];
  const shutter=Math.max(0,strikeLens(Math.max(cut,sec-.013)).eye[2]-eye[2]);
  for(let i=0;i<278;i++){
    const a=rand()*tau;
    const z=.36+mod(rand()*6.7-travel,6.7);
    const radius=.24+rand()*2.31;
    const length=shutter*(.66+1.46*rand());
    const fade=smoothstep(.36,1.24,z)*(1-smoothstep(5.65,7.06,z));
    const power=k*fade*(.068+.38*rand()**4);
    const x=radius*cos(a),y=radius*sin(a);
    g.push({a:[x,y,eye[2]-z],b:[x,y,eye[2]-z-length],alpha:power,w:.0015+rand()**3*.005,color:i%5?ice:pearl});
  }
  return <GlowQuads items={g} nearFade={[.25,.61]}/>;
}

// 压力沿原始裂纹剥落细屑。离开喷口后保留初速和自转。
// 细小岩屑有不同的速度和失光时间，靠火面的亮边随自转而变。
function rockCloud() {
  const rand=mulberry32(402239);
  const birth:number[]=[], velocity:number[]=[], chip:number[]=[], mineral:number[]=[];
  addEarlyChips(birth,velocity,chip,mineral);
  // 细屑从被掀开的破口取样，原有大板块仍由方壳实例负责，不能另起一个球状岩堆。
  const {count,attributes}=shellModel();
  const face=attributes.rest.array,links=attributes.motion.array;
  const roots:number[]=[];
  for(let i=0;i<count;i++)if(links[i*3]>.48&&attributes.strata.array[i*3]>.02)roots.push(i);
  for(let i=0;i<2210;i++){
    const index=roots[Math.floor(rand()*roots.length)];
    const id=attributes.plate.array[2*index]%plateCount;
    const origin=vec(0,0,0).fromArray(face,4*index);
    const seed=rand(),temp=rand();
    const normal=origin.clone().normalize();
    const radius=.0032+.014*rand()**2.7;
    const release=plateRelease(id)+.006+.138*rand()**1.72;
    const speed=(2.1+4.32*rand())*(1-.29*seed);
    const v=normal.add(vec(.35*rand()-.175,.41*rand()-.205,.37*rand()-.185)).normalize().multiplyScalar(speed);
    birth.push(origin.x,origin.y,origin.z,release);
    velocity.push(v.x,v.y,v.z,(rand()>.5?1:-1)*(4.65+rand()*14.5));
    chip.push(0,0,0,radius);
    mineral.push(seed,temp,rand(),0);
  }
  const base=new T.BoxGeometry();
  const geo=new T.InstancedBufferGeometry();
  geo.setIndex(base.index);
  for(const [k,v] of Object.entries(base.attributes)) geo.setAttribute(k,v);
  for(const [name,values] of [['birth',birth],['velocity',velocity],['chip',chip],['mineral',mineral]] as const){
    geo.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),4));
  }
  geo.instanceCount=birth.length/4;
  return geo;
}

export function Ejecta({age,passage=0}:{age:number;passage?:number}) {
  const geometry=useMemo(rockCloud,[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  geometry.instanceCount=age<=.015 ? earlyChipCount : geometry.getAttribute('birth').count;
  return <mesh geometry={geometry} quaternion={viewTilt} frustumCulled={false}>
    <shaderMaterial uniforms={{age:{value:age},passage:{value:passage},...burstUniforms(age)}} vertexShader={`
      attribute vec4 birth,velocity,chip,mineral;
      uniform float age,passage;
      varying vec3 colorRock;
      varying vec2 tile;
      ${burstLight}
      vec3 tumble(vec3 p,vec3 axis,float s,float c){
        return p*c+cross(axis,p)*s+axis*dot(p,axis)*(1.-c);
      }
      void main(){
        float seed=mineral.x;
        float t=max(0.,age-birth.w);
        float average=mineral.w;
        float rapid=1.-exp(-t*14.);
        vec3 pivot=birth.xyz+velocity.xyz*(.91*t+.106*rapid);
        vec3 axis=normalize(vec3(sin(seed*47.),cos(seed*29.+.33),sin(seed*76.+2.3)));
        float theta=seed*18.+velocity.w*t;
        float s=sin(theta),c=cos(theta);
        vec3 n=tumble(normal,axis,s,c);
        float depth=-(modelViewMatrix*vec4(pivot,1.)).z;
        float erosion=smoothstep(.972+seed*.48,1.49+seed*.38,t);
        float show=smoothstep(.0,.016,t)*(1.-erosion)*smoothstep(.52,1.68,depth);
        if(birth.w<0.) show*=1.-smoothstep(.16+.08*seed,.31+.11*seed,t);
        // 翻到月背仍是同一批碎壳。距离镜头太近的炭块淡出，只留细屑擦身。
        if(passage>0.)show*=smoothstep(3.,11.,depth)*(1.-smoothstep(.31,.78,passage))
          *smoothstep(.68,.93,seed)*(.75-.55*average);
        vec3 offset=tumble(chip.xyz+position*chip.w,axis,s,c);
        vec3 p=pivot+offset*show;
        float front=max(0.,dot(n,-normalize(pivot)));
        float glint=pow(max(0.,dot(n,normalize(vec3(-.53,.31,.81)))),3.);
        float rough=.64+.36*mineral.z;
        float temp=(1.-smoothstep(.13,1.62,t))*(.26+.74*mineral.y);
        vec3 carbon=vec3(.008,.005,.006)*rough+vec3(.018,.027,.043)*glint;
        vec3 ember=mix(vec3(.06,.007,.003),vec3(.48,.039,.006),mineral.y*mineral.y);
        float slag=(1.-average)*.28+average*.045;
        colorRock=carbon+ember*rough*temp*(.14*slag+.29*front+.14*glint);
        colorRock+=scatteredLight(p,n,age)*rough*(.54+.31*mineral.y);
        if(birth.w<0.) colorRock+=vec3(.95,.145,.021)*temp*(.19+.87*glint)*exp(-t*11.);
        tile=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`} fragmentShader={`
        varying vec3 colorRock;
        varying vec2 tile;
        void main(){
          vec2 edge=min(tile,1.-tile);
          float ring=smoothstep(.0,.12,min(edge.x,edge.y));
          gl_FragColor=vec4(colorRock*(.73+.27*ring),1.);
        }`}/>
  </mesh>;
}
