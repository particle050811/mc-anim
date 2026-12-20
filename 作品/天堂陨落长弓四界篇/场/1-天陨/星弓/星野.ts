// 参考本机 Avaritia 1.12.2-3.3.0.37 的 Cosmic 疏密、冷色与分时闪烁。星簇在暗芯内按方格程序生成。
// 近层的四芒亮星移动稍快，远层留成冷色单点。方格与物品一起弯曲，不受屏幕像素原点影响。
import { space } from '../星幕.tsx';
import { inlay } from '../星银弓臂.ts';

export const skyInlay=space+/* glsl */`
vec3 skyCell(vec2 uv,vec2 eye,float z,float sec){
  float pitch=2.38+.61*z;
  vec2 at=(uv+eye*(.62+.66*z)+vec2(.17,-.074)*sec*(.43+.24*z))/pitch+vec2(2.71*z,4.43*z);
  vec2 tile=floor(at);
  float chance=hash21(tile+z*7.71);
  if(chance>.37)return vec3(0.);
  vec2 center=floor(vec2(hash21(tile+19.21),hash21(tile+65.7))*3.)+3.;
  vec2 q=abs(floor(fract(at)*9.)-center);
  float radius=max(q.x,q.y),offset=min(q.x,q.y);
  if(radius>2.)return vec3(0.);
  float seed=hash21(tile+z*8.2+5.86);
  float period=floor(11.+37.*seed);
  float phase=mod(floor(sec*20.+.001)+floor(91.*chance),period);
  float pulse=1.-smoothstep(.2,3.1,abs(phase-3.));
  float nearStar=smoothstep(1.1,3.2,z);
  float twinkle=.49+.21*sin(sec*2.2+seed*12.)+.72*pulse;
  float centre=.62+.74*nearStar;
  float point=radius<.5?centre:offset<.5?(radius<1.5?.17+.41*pulse:.23*pulse)*nearStar:0.;
  vec3 hue=mix(vec3(.24,.61,1.),vec3(.64,.97,.94),hash21(tile+z*9.63));
  return hue*(point*twinkle);
}

uniform float elapsed,draw;

// 每颗星只占几枚方格，格面固定。中心从一格移向下一格时交接亮度，避免近景整块跳动。
float crossLight(vec2 q,float power){
  vec2 d=abs(q);
  float r=max(d.x,d.y);
  if(r<.5)return 1.;
  if(min(d.x,d.y)>.5)return r<1.5?.069*power:0.;
  return r<1.5?.27+.28*power:r<2.5?.23*power:0.;
}
float glint(vec2 pos,vec2 centre,float power){
  vec2 c=centre*2.-.5;
  vec2 q=floor(pos*2.)-floor(c);
  vec2 f=smoothstep(vec2(.09),vec2(.91),fract(c));
  float a=mix(crossLight(q,power),crossLight(q-vec2(1.,0.),power),f.x);
  float b=mix(crossLight(q-vec2(0.,1.),power),crossLight(q-1.,power),f.x);
  return mix(a,b,f.y);
}

vec2 pointAt(float side,float s,float w){
  return .5*vec2(s*side-w,s*side+w);
}

// 广阔的暗色保留给星群间的空隙。近层的一颗方星使暗槽在物品栏尺寸下仍能读出来。
vec3 firmament(vec2 pos,vec2 eye,float sec,float charge,float level){
  vec2 cell=floor(pos*2.)*.5;
  float mist=field(cell*.34+eye*.2+vec2(.12,-.027)*sec);
  float light=.5+.5*sin(sec*.32+cell.x*.28+cell.y*.16+mist*3.);
  vec3 ground=mix(vec3(.0009,.002,.007),vec3(.006,.022,.044),mist*light);
  float side=sign(pos.x+pos.y);
  vec3 shine=vec3(0.);
  vec2 shift=pointAt(side,level*1.43,-level*.67);
  for(int i=0;i<5;i++)shine+=skyCell(pos-shift*float(i),eye,float(i),sec);
  float pulse=.5+.5*sin(sec*4.3+side*.97);
  float s=40.+.78*sin(sec*1.26+side);
  vec2 anchor=pointAt(side,s,2.69-.65*(s-40.))-eye*.45;
  float beacon=glint(pos,anchor,pulse)*(.91+.63*pulse+charge)*(1.-.73*level);
  float grain=max(fwidth(pos).x,fwidth(pos).y)*2.;
  float density=1.-smoothstep(.56,1.37,grain);
  return ground+mix(vec3(.017,.031,.043),shine,density)*(1.08+1.83*charge)
    +vec3(.47,.95,1.27)*beacon;
}

// 星髓的流星分列两侧，沿暗槽逐步抵达外端。蓄力前后都由同一套姿态取值。
vec3 river(vec2 pos,float level,float charge){
  float side=sign(pos.x+pos.y);
  float head=14.+30.*level+side*.72;
  float intensity=0.;
  for(int i=0;i<3;i++){
    float s=head-float(i)*2.94;
    vec2 at=pointAt(side,s,16.-.0087*s*s);
    intensity+=glint(pos,at,.95)*pow(.45,float(i));
  }
  float tail=abs(abs(pos.x+pos.y)-head);
  float veil=1.-smoothstep(0.,7.6,tail);
  return (vec3(.007,.041,.079)*veil+vec3(.63,1.12,1.49)*intensity)*
         smoothstep(.01,.2,level)*(.97+.69*charge);
}

// 断星的光脉在握点两侧错开，穿过透明感的细腰和黑色镶面，越过副梢后点亮主梢。
vec3 enamel(vec3 material,vec3 grain,vec2 eye,float sec,float charge){
  vec2 p=grain.xy*64.;
  float side=sign(p.x+p.y);
  float s=mod(elapsed*17.3+7.+side*1.93,55.)+10.;
  float kind=floor(grain.z+.5);
  if(kind==${inlay.tip}.||kind==${inlay.spur}.){
    float u=kind==${inlay.tip}.?60.3:45.;
    float flash=1.-smoothstep(.13,3.94,abs(s-u));
    return material+vec3(.32,1.36,1.65)*flash;
  }
  float level=kind==${inlay.river}.?draw*smoothstep(.01,.19,charge):0.;
  vec3 c;
  if(grain.z<0.){
    vec2 cell=floor(p)+.5;
    float wave=.5+.5*sin(3.2*sec-abs(cell.x+cell.y)*.212);
    vec3 pulse=vec3(.064,.75,.72)*(.59+.39*wave+charge*.89);
    float strength=-grain.z;
    c=vec3(.001,.024,.041)+pulse*strength*strength+vec3(.035,.127,.097)*strength;
  }else{
    c=firmament(p,eye,sec,charge,level);
    if(kind==${inlay.river}.)return c+river(p,level,charge);
    if(kind==${inlay.sky}.)return c;
  }
  float d=s<35.?19.7-.4*s:s<48.?5.7-.79*(s-35.):s<53.?-4.57-.15*(s-48.):-5.32+.55*(s-53.);
  float spark=glint(p,pointAt(side,s,d),.79);
  spark*=smoothstep(10.,14.,s)*(1.-smoothstep(54.,60.5,s));
  return c+vec3(.78,1.25,1.27)*spark*(1.32+.52*charge);
}`;
