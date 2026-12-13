// 同一台相机拍酒狐和实心月壳。封面压缩纵深，让瞳孔、箭芒与月心顺着一条斜线阅读。
// 左侧由青紫星云勾边，右侧让日冕照穿暗云。光丝、星尘、月壳都测试真实视深。
import * as T from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { LivingMoon } from '../../场/1-天陨/血月.tsx';
import { lunarAttitude } from '../../场/1-天陨/月爆机位.ts';
import { moonSide } from '../../场/1-天陨/天体.ts';
import { space } from '../../场/1-天陨/星幕.tsx';
import { hunterRig } from './人物.tsx';

const vertex=/* glsl */`
varying vec2 pixel;
void main(){
  pixel=vec2(uv.x*1280.,(1.-uv.y)*720.);
  gl_Position=vec4(position.xy,1.,1.);
}`;
const background=space+/* glsl */`
varying vec2 pixel;
uniform vec2 center;
float curl(vec2 p){
  return dust(p+vec2(dust(p*.79),dust(-p*.62))*.87);
}
void main(){
  vec2 p=pixel/720.;
  vec2 d=(pixel-center)/116.;
  float r=max(.001,length(d));
  vec2 a=d/r;
  float seed=curl(p*4.42+vec2(-8.8,1.64));
  float tear=curl(11.5*p+.84*seed);
  float edge=smoothstep(.27,.86,seed+tear*.29);
  float veil=pow(max(0.,1.-abs(.85*p.y+.46*p.x-.84+seed*.28-.062*tear)),6.);
  vec3 sky=mix(vec3(.0018,.002,.019),vec3(.057,.021,.133),edge*edge);
  vec3 ice=mix(vec3(.158,.026,.54),vec3(.011,.49,1.),smoothstep(.36,.86,seed+tear*.13));
  float light=pow(dust(vec2(p.x*2.1,p.y*3.2)+vec2(5.2,.095)),3.);
  sky+=ice*(.14+.73*edge+2.8*light)*veil;
  float left=1.-smoothstep(.05,.98,p.x);
  sky+=vec3(.06,.096,.51)*left*pow(tear,2.);
  float farSide=smoothstep(.74,1.54,p.x);
  float cloud=pow(max(0.,.39+seed-.62*tear),2.);
  sky=mix(sky,vec3(.017,.0018,.021)+vec3(.56,.019,.079)*cloud,farSide);
  float chroma=stars(p*113.,.043)*3.8+stars(p*240.,.087)*1.49+stars(p*521.,.136)*.81;
  sky+=chroma*mix(vec3(.39,.76,1.),vec3(1.,.55,.49),farSide)*(.17+tear*tear);
  // 低频辉光托住真实日珥，细束在不连续的暗尘背后分叉，避免平均分布的辐射线。
  float wind=dust(a*5.+.47*r+seed*.67);
  float streams=field(a*69.+.09*r+.42*wind);
  float jet=pow(max(0.,streams*.69+wind*.76-.27),3.);
  float grain=dust(p*71.+vec2(.84*seed,tear));
  float beam=pow(max(.001,dot(a,normalize(vec2(.96,-.41)))),12.)+.18;
  float shadow=pow(max(0.,1.-1.006*tear+.46*grain),1.85);
  float arc=exp(-max(0.,r-1.)*2.24);
  sky+=vec3(1.14,.016,.011)*arc*(.19+.74*wind+.36*grain);
  sky+=vec3(2.1,.28,.053)*exp(-max(0.,r-1.)*1.31)*shadow*(.47+1.32*wind*wind+1.6*jet);
  sky+=vec3(1.56,.27,.11)*beam*(.19+jet+.58*shadow)*exp(-.59*r);
  float bottom=smoothstep(435.,684.,pixel.y);
  sky*=mix(1.,.084,bottom);
  sky*=1.-.47*smoothstep(.55,1.22,length((pixel-vec2(640.,332.))/vec2(681.,442.)));
  gl_FragColor=vec4(sky,1.);
}`;

type Rig=ReturnType<typeof hunterRig>;
const white:Rgb=[1.77,1.72,1.63],warm:Rgb=[2.03,.49,.048],red:Rgb=[1.4,.042,.014];
const cold:Rgb=[.046,.66,2.18],lilac:Rgb=[.66,.14,1.41];
function stream(rig:Rig,x:number,y:number){
  const items:GlowItem[]=[];
  const random=mulberry32(189527);
  function stroke(ax:number,ay:number,bx:number,by:number,d:number,color:Rgb,w:number,alpha:number){
    items.push({a:rig.at(ax,ay,d).toArray(),b:rig.at(bx,by,d).toArray(),w:rig.size(w,d),color,alpha});
  }
  const {sin,cos,PI}=Math;
  for(let i=0;i<1054;i++){
    const angle=2*PI*random();
    const radius=116+random()**1.36*530;
    const px=x+radius*cos(angle),py=y+radius*sin(angle);
    if(px<0||py<0||px>1300||py>580||px<697&&py>95)continue;
    const front=i%8===0,streak=(front?93:53)*random()**5+1.5;
    const d=front?3.7:17.4;
    const ink=i%9===0?white:i%3===0?red:warm;
    const u=px+streak*cos(angle+.12),v=py+streak*sin(angle+.12);
    const w=.22+random()**2*(front?1.92:1.19);
    stroke(px,py,u,v,d,ink,w,.21+.57*random());
    if(i%3===1)stroke(px,py,u,v,d,ink,w*3.21,.1);
  }
  // 施法环在人物背后。弓和双眼直接遮住它，前景只留几枚擦镜的小火星。
  const ray=(r:number,a:number)=>[
    423+r*(1.15*cos(a)+.27*sin(a)),312+r*(-.33*cos(a)+.93*sin(a))];
  for(const radius of [273,281,309,363]){
    for(let i=0;i<384;i++){
      const a=i*2*PI/384;
      const [ax,ay]=ray(radius,a),[bx,by]=ray(radius,a+2*PI/384);
      if(ax>740||ay>538)continue;
      const alpha=.04+.32*(.5+.5*cos(7*a))**2;
      const col=radius<300?cold:radius<350?lilac:warm;
      stroke(ax,ay,bx,by,4.61,col,radius===281?1.3:.63,alpha*1.49);
      if(radius===273&&i%4===0){
        const [x1,y1]=ray(radius-(i%16===0?22:7),a);
        stroke(ax,ay,x1,y1,4.62,cold,1.24,alpha*1.8);
      }
    }
  }
  for(let i=0;i<690;i++){
    const px=random()*771,py=random()*657;
    const d=i%11===0?1.45:4.82;
    if(d<2&&px>201&&px<568&&py>133&&py<465)continue;
    const hx=(.3+random()**4)*(d<2?2.09:1.04);
    const glide=.61+random()**5*(d<2?106:41);
    const tint=i%5===0?warm:i%7===1?white:i%3===0?lilac:cold;
    stroke(px,py,px-glide,py+glide*(.33+.41*random()),d,tint,hx,.27+random()*.71);
    if(hx>.65)stroke(px,py,px-glide,py+.46*glide,d,tint,hx*4.5,.071);
  }
  // 几颗有侧棱的折射星和切线亮芒越过画框。用深度避开瞄准眼和物品名。
  for(const [ax,ay,size,angle,d] of [
    [122,221,23,-.43,3.81],[678,86,17,.29,3.96],[627,395,11,.34,2.53],
    [176,425,13,-.36,1.78],[799,472,22,.31,1.72],[82,562,27,.21,1.67],
    [1056,392,11,-.38,2.46],[1175,430,36,.32,2.35],[1062,90,7,-.21,3.9],
    [453,72,7,.11,2.57],[253,178,9,.84,4.21],[879,77,12,.22,15.2],
  ]){
    const c=ax>826?warm:cold;
    stroke(ax,ay,ax,ay,d,c,size*1.34,.35);
    stroke(ax,ay,ax,ay,d,white,size*.29,1.95);
    for(let step=0;step<4;step++){
      const phi=angle+step*.5*PI;
      const end=size*(step%2===0?.71:1.39);
      const dx=cos(phi)*end,dy=sin(phi)*end;
      stroke(ax,ay,ax+dx,ay+dy,d,c,size*.044,.97);
      stroke(ax,ay,ax+dx*.37,ay+dy*.37,d,white,size*.052,1.19);
      stroke(ax+dx*.31,ay+dy*.31,ax+dx*.61,ay+dy*.61,d,c,size*.13,.103);
    }
  }
  return items;
}

export function Firmament({variant}:{variant:number}){
  const rig=hunterRig(variant);
  const x=908,y=193,depth=12;
  const sec=variant===0?1.724:variant===1?2.556:2.071;
  const turn=new T.Quaternion().setFromEuler(new T.Euler(.08,-.063,-.148,'YXZ'));
  const rotation=rig.rotation.clone().multiply(turn).multiply(lunarAttitude(sec).invert());
  return <>
    <mesh frustumCulled={false} renderOrder={-100}>
      <planeGeometry args={[2,2]}/>
      <shaderMaterial vertexShader={vertex} fragmentShader={background} depthWrite={false}
        uniforms={{center:{value:new T.Vector2(x,y)}}}/>
    </mesh>
    <group position={rig.at(x,y,depth)} quaternion={rotation} scale={rig.size(189,depth)/moonSide}>
      <LivingMoon sec={sec} crimson={[.83,1.32,1.63][variant]}/>
    </group>
    <GlowQuads items={stream(rig,x,y)} nearFade={[.12,.54]} renderOrder={9}/>
  </>;
}
