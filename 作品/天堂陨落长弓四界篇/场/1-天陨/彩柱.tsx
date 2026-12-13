import { colors, type Glint } from './林地落点.ts';
// 主世界的魔法星图试镜。外圈从星带中依次垂落，主光点继续飞向原来的实景机位。
// 支持在星图或主世界局部原点单独叠放。以秒计时，Y 向上；附加图层不挂镜头和天空。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { clamp, lerp, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { earthLights, scars } from '../../场/1-天陨/地壳.ts';
import { infectionPattern } from '../../场/1-天陨/菌床.ts';
import { scanLight, WorldScan } from './主界星图.tsx';

import { pillarClock,pillarDuration,terrainScale } from './星图机位.ts';
export { pillarClock,pillarDuration,pillarLens } from './星图机位.ts';
const open=1.3,close=.38;
const clusters=scars('earth');
const pearl:Rgb=[2.9,2.65,1.91];
export const pillarLight=(sec:number,duration=pillarDuration)=>scanLight(pillarClock(sec,duration));
export const worldReveal=(sec:number,duration=pillarDuration)=>smoothstep(1.27,1.27+.19*(duration-open-close),sec);

type Clock={sec:number; duration?:number};
type Layer=Clock & {
  /** 星图竖向比例收回实景的程度。叠到实景上给 1。 */
  terrainMix?:number;
  /** 可传已选试镜网格高度，省略时采用工程中已有的地表样点。 */
  heightAt?:(x:number,z:number)=>number;
  mist?:boolean;
  strength?:number;
};
const ratio=(duration:number)=>(duration-open-close)/(pillarDuration-open-close);
export const pillarBeat=(sec:number,duration=pillarDuration)=>open+(sec-open)/ratio(duration);

const tailEnd=(t:number)=>1-smoothstep(2.34,2.70,t);

// 光束使用挖除表里的原始采样点，星图镜头的慢放只作用在相机上。
export const trialPillars=earthLights;
const lights=earthLights;
const flash=(time:number)=>smoothstep(-.008,.013,time)*(1-smoothstep(.035,.171,time));
const lifetime=(s:Glint,t:number)=>smoothstep(s.start,s.start+.028,t)*
  (1-smoothstep(s.start+s.fall+s.hold*.29,s.start+s.fall+s.hold,t))*tailEnd(t);
const fraction=(s:Glint,t:number)=>clamp((t-s.start)/s.fall,0,1);
const edge=(s:Glint,t:number)=>s.height*(1-fraction(s,t)**1.35);

// 纵向分片在同一世界竖线上取光。横向按透视宽度投影，远景细线保留最小像素覆盖。
function columns(heightAt?:Layer['heightAt']){
  const geo=new T.InstancedBufferGeometry();
  const points:number[]=[],faces:number[]=[];
  for(let i=0;i<=16;i++){
    const k=i*2;
    points.push(-1,i/16,0,1,i/16,0);
    if(i)faces.push(k-2,k-1,k,k,k-1,k+1);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setIndex(faces);
  const bed:number[]=[],color:number[]=[],notes:number[]=[],style:number[]=[];
  for(const s of lights){
    bed.push(s.x,s.y,s.z,s.height);
    color.push(...s.tint,s.weight);
    notes.push(s.start,s.fall,s.hold,s.phase);
    style.push(heightAt?.(s.x,s.z)??s.y,s.major?1:0);
  }
  for(const [name,values,size] of [['bed',bed,4],['tone',color,4],['notes',notes,4],['pattern',style,2]] as const){
    geo.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),size));
  }
  geo.instanceCount=lights.length;
  return geo;
}
const beamVertex=/* glsl */`
attribute vec4 bed,tone,notes;
attribute vec2 pattern;
uniform float time,relief,actual,gain;
varying vec4 source;
varying vec3 radial;
varying vec3 plume;
void main(){
  float since=time-notes.x;
  float age=since-notes.y;
  float fall=clamp(since/notes.y,0.,1.);
  float life=smoothstep(0.,.028,since)*(1.-smoothstep(notes.z*.29,notes.z,age))*gain;
  if(life<.0001){gl_Position=vec4(2.,2.,2.,1.);return;}
  float front=1.-pow(fall,1.35);
  float level=mix(front,1.,position.y);
  float y=mix(pattern.x*relief,bed.y,max(actual,fall))+level*bed.w;
  vec3 v=(modelViewMatrix*vec4(bed.x,y,bed.z,1.)).xyz;
  vec3 up=mat3(modelViewMatrix)*vec3(0.,1.,0.);
  vec2 along=up.xy*(-v.z)+up.z*v.xy;
  vec2 normal=vec2(-along.y,along.x)/max(.001,length(along));
  float pixel=max(.003,-v.z/(360.*projectionMatrix[1][1]));
  float width=clamp((3.6+tone.w*10.)*(.84+.44*level),3.*pixel,24.*pixel);
  v.xy+=position.x*normal*width;
  float fog=smoothstep(49.,204.,-v.z)*(1.-.64*smoothstep(920.,2180.,-v.z));
  radial=vec3(position.x,level,position.y);
  source=vec4(tone.rgb,life*fog);
  plume=vec3(tone.w,age,notes.w);
  gl_Position=projectionMatrix*vec4(v,1.);
}`;
const beamPixel=/* glsl */`
uniform float time,opacity;
varying vec4 source;
varying vec3 radial;
varying vec3 plume;
void main(){
  float r=abs(radial.x),h=radial.y;
  float major=smoothstep(.84,1.34,plume.x);
  float rush=sin(h*32.+time*47.+plume.z);
  float streak=.89+.11*rush;
  float bank=exp(-r*r*4.9);
  float seam=exp(-r*r*46.);
  float core=exp(-r*r*131.);
  float edge=exp(-pow(abs(r-.34)*13.,2.));
  float beam=smoothstep(.0,.026,1.-h)*(1.-smoothstep(.46,1.,h));
  // 多重采样时像素中心可位于极短的尖端三角形外。限制外插，避免辉光把单个负距离放大到满幅。
  float travel=exp(-clamp(radial.z,0.,1.)*22.);
  float power=source.a*opacity*(.45+.7*plume.x)*beam;
  float flare=exp(-abs(plume.y-.014)*26.);
  vec3 glow=source.rgb*(bank*.129+seam*1.06+edge*.19*major)*streak;
  glow+=mix(source.rgb,vec3(1.51,1.44,1.32),.61)*core*(.53+major*.65);
  glow+=source.rgb*(.3*bank+1.5*seam)*travel*(.75+flare);
  gl_FragColor=vec4(glow,clamp(power,0.,1.75));
}`;

// 两层高度不同的破云，单独位于山尖与高空之间。云脊随世界缓移，局部被光柱照透。
// 相机在云中时按实际眼高退去近层，避免斜穿面片的一帧硬边。
const airVertex=/* glsl */`
uniform float layer;
varying vec3 cloud;
varying float depth;
void main(){
  vec2 p=position.xy;
  float h=118.+72.*layer+17.*sin(p.x*.006+p.y*.002+layer*2.)+11.*cos(p.y*.008-p.x*.003);
  h-=dot(p,p)*.000042;
  cloud=vec3(p.x,h,p.y);
  vec3 eye=transpose(mat3(modelViewMatrix))*(-modelViewMatrix[3].xyz);
  vec4 v=modelViewMatrix*vec4(cloud,1.);
  depth=smoothstep(6.,96.,eye.y-h)*smoothstep(12.,118.,-v.z);
  gl_Position=projectionMatrix*v;
}`;
const airPixel=/* glsl */`
uniform float time,layer,gain;
uniform vec4 hotspots[${clusters.length-1}];
uniform vec3 hues[${clusters.length-1}];
varying vec3 cloud;
varying float depth;
`+infectionPattern+/* glsl */`
float air(vec2 p){
  return .58*colonyValue(p)+.26*colonyValue(p*2.31+8.4)+.16*colonyValue(p*5.71-.8);
}
void main(){
  vec2 p=cloud.xz;
  float r=length(p);
  float coast=1.-smoothstep(918.,1420.,r);
  if(coast*depth<.005)discard;
  vec2 q=mat2(.71,.4,-.46,1.36)*p*.0054+vec2(.135*time,layer*13.3);
  q+=.24*vec2(colonyValue(q*2.+12.),colonyValue(q*.95+4.8));
  float shape=air(q);
  float margin=air(q+vec2(.081,-.055));
  float thin=colonyValue(q*16.7);
  float place=shape+.062*(thin-.5);
  float density=smoothstep(.43+.082*layer,.729,place);
  float sun=clamp(.32+(shape-margin)*5.48,0.,1.);
  vec3 color=mix(vec3(.031,.045,.089),vec3(.226,.302,.376),sun);
  color+=vec3(.086,.048,.038)*smoothstep(.32,.75,place);
  vec3 light=vec3(0.);
  for(int i=0;i<${clusters.length-1};i++){
    vec2 d=(p-hotspots[i].xy)/hotspots[i].w;
    light+=hues[i]*(hotspots[i].z*exp(-dot(d,d)*1.57));
  }
  float opening=smoothstep(60.,270.,r);
  float alpha=density*gain*coast*depth*(.18+.82*opening)*(.50-.13*layer);
  gl_FragColor=vec4(color+light*(.33+.29*thin),alpha);
}`;

function Mist({t,sec,gain}:{t:number;sec:number;gain:number}){
  const tones=useMemo(()=>colors.slice(1).map(rgb=>new T.Vector3(...rgb)),[]);
  const stamps=useMemo(()=>clusters.slice(1).map(s=>new T.Vector4(s.x,s.z,0,s.r*.91)),[]);
  let k=0;
  for(const s of lights){
    if(!s.major)continue;
    const charge=smoothstep(s.start+.018,s.start+s.fall,t)*(1-smoothstep(s.start+s.fall+.029,s.start+s.fall+.41,t));
    stamps[k++].z=charge;
  }
  return <>{[0,1].map(layer=><mesh key={layer} renderOrder={14+layer} frustumCulled={false}>
    <planeGeometry args={[3060,3060,60,60]}/>
    <shaderMaterial vertexShader={airVertex} fragmentShader={airPixel} transparent depthWrite={false} side={T.DoubleSide} forceSinglePass
      uniforms={{time:{value:sec},layer:{value:layer},gain:{value:gain},hotspots:{value:stamps},hues:{value:tones}}}/>
  </mesh>)}</>;
}

// 区域闪亮先于余光，地表浮起少量晶片。核光留在落格上，周围彩光向外分散。
function scintillation(t:number,relief:number,mix:number,amount:number,heightAt:Layer['heightAt']){
  const glints:GlowItem[]=[];
  for(const s of lights){
    const pulse=lifetime(s,t)*amount;
    if(pulse<.0005)continue;
    const floor=heightAt?lerp(heightAt(s.x,s.z)*relief,s.y,Math.max(mix,fraction(s,t))):s.y;
    const age=t-s.start-s.fall;
    const front=edge(s,t);
    const high:V3=[s.x,floor+front+.3,s.z];
    const w=s.weight;
    const flare=flash(age);
    const bright=pulse*(.19+.64*w)*smoothstep(.04,.217,w);
    glints.push({a:high,w:3.4+3.8*w,color:pearl,alpha:bright*(.73+2.41*flare),hot:.33},
      {a:high,w:9.6+13.7*w,color:s.tint,alpha:bright*(.43+.82*flare)});
    if(age<-.011)continue;
    const at:V3=[s.x,floor+2.8,s.z];
    glints.push({a:at,w:16+49*w,color:s.tint,alpha:bright*(.13+.43*flare)});
    if(!s.major){
      // 次级光束也穿透地层。碰撞泛光收紧到格顶，火星速度和光柱本身的前进速度分开。
      if(age<0)continue;
      const dust=1-smoothstep(.024,.205,age);
      const color:Rgb=[2.85,.79,.205];
      const burst=amount*(.51+.62*w)*dust;
      glints.push({a:at,w:8+21*w,color,alpha:burst*1.83,hot:.27});
      for(let j=0;j<6;j++){
        const angle=s.phase+j*2.4;
        const radial=41+w*64+Math.sin(angle*3)*21;
        const mark=(u:number):V3=>[s.x+Math.cos(angle)*radial*u,
          floor+1.9+u*(97+63*Math.cos(angle*7)-164*u),s.z+Math.sin(angle)*radial*u];
        glints.push({a:mark(age),b:mark(Math.max(0,age-.042)),w:1.27+.5*w,
          color:j&1?color:pearl,alpha:burst*1.91});
      }
      continue;
    }
    for(let j=0;j<12;j++){
      const a=s.phase+j*2.4;
      const rise=Math.max(0,age)*(.79+.21*Math.cos(a*14.));
      const advance=(v:number):V3=>[s.x+Math.cos(a)*v*122,floor+2+v*(68-v*167),s.z+Math.sin(a)*v*122];
      glints.push({a:advance(rise),b:advance(Math.max(0,rise-.034)),w:1.09,color:j%4?s.tint:pearl,
        alpha:bright*(1-smoothstep(.028,.19,rise))*1.36});
    }
  }
  return glints;
}

/** 不接管天空、镜头或真实地形。接到主世界时挂在已有的局部 Y 朝上组内。 */
export function PillarVeil({sec,duration=pillarDuration,terrainMix=0,heightAt,mist=true,strength=1}:Layer){
  const time=pillarClock(sec,duration);
  const t=pillarBeat(sec,duration);
  const alpha=smoothstep(open,open+.094,sec)*(1-smoothstep(duration-.38,duration-.032,sec));
  const geo=useMemo(()=>columns(heightAt),[heightAt]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  if(alpha<=0)return null;
  const colorGain=alpha*strength;
  const relief=heightAt?terrainScale(time):1;
  const lit=scintillation(t,relief,terrainMix,colorGain,heightAt);
  const fogGain=alpha*smoothstep(open+.08,open+.46,sec)*(1-smoothstep(duration-.45,duration-.093,sec));
  return <>
    {t<2.70&&<mesh geometry={geo} frustumCulled={false} renderOrder={9}>
      <shaderMaterial transparent blending={T.AdditiveBlending} depthWrite={false} side={T.DoubleSide} forceSinglePass
        vertexShader={beamVertex} fragmentShader={beamPixel}
        uniforms={{time:{value:t},actual:{value:terrainMix},relief:{value:relief},gain:{value:tailEnd(t)},opacity:{value:colorGain}}}/>
    </mesh>}
    {mist&&fogGain>.001&&<Mist sec={sec} t={t} gain={fogGain}/>}
    <GlowQuads renderOrder={11} nearFade={[3,21]} items={lit}/>
  </>;
}

/** 星图独立预览。已有主世界背景时改用 PillarVeil。 */
export function PillarScan({sec,duration=pillarDuration}:Clock){
  return <>
    <WorldScan sec={pillarClock(sec,duration)}/>
    <PillarVeil sec={sec} duration={duration}/>
  </>;
}
