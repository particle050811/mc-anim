// 参考本机 Avaritia 1.12.2-3.3.0.37 的 Cosmic 疏密、冷色与分时闪烁。星簇在暗芯内按方格程序生成。
// 近层的四芒亮星移动稍快，远层留成冷色单点。方格与物品一起弯曲，不受屏幕像素原点影响。
import { space } from '../星幕.tsx';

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

// 每侧各有一颗较大的十字方星。近景能看见四个台阶，缩到物品栏后保留中心的一点。
float glint(vec2 pos,vec2 centre,float power){
  vec2 stepAt=abs(floor(pos*2.)-floor(centre*2.));
  float radius=max(stepAt.x,stepAt.y);
  if(radius<.5)return 1.;
  if(min(stepAt.x,stepAt.y)>.5)return radius<1.5?.069*power:0.;
  return radius<1.5?.27+.28*power:radius<2.5?.23*power:0.;
}

vec3 inlay(vec2 xy,vec2 eye,float sec,float charge){
  vec2 pos=xy*64.;
  vec2 cell=floor(pos*2.)*.5;
  float mist=field(cell*.34+eye*.2+vec2(.12,-.027)*sec);
  float light=.5+.5*sin(sec*.32+cell.x*.28+cell.y*.16+mist*3.);
  vec3 ground=mix(vec3(.0009,.002,.007),vec3(.006,.022,.044),mist*light);
  vec3 shine=vec3(0.);
  for(int i=0;i<5;i++)shine+=skyCell(pos,eye,float(i),sec);
  float side=sign(pos.x+pos.y);
  float pulse=.5+.5*sin(sec*4.3+side*.97);
  float s=40.+.78*sin(sec*1.26+side);
  float w=2.69-.65*(s-40.);
  vec2 anchor=.5*vec2(s*side-w,s*side+w)-eye*.45;
  float beacon=glint(pos,anchor,pulse)*(.83+.49*pulse+charge);
  float grain=max(fwidth(xy).x,fwidth(xy).y)*128.;
  float density=1.-smoothstep(.56,1.37,grain);
  return ground+mix(vec3(.017,.031,.043),shine,density)*(1.08+1.83*charge)
    +vec3(.47,.95,1.27)*beacon;
}

// 连接段共用同一条由握点向外推进的宽光带。边沿只透出深青，不再形成孤立白点。
vec3 current(vec2 xy,float strength,float sec,float charge){
  vec2 cells=floor((xy+.5)*64.);
  float run=abs(cells.x+cells.y-63.);
  float wave=.5+.5*sin(3.2*sec-run*.212);
  vec3 deep=vec3(.001,.024,.041);
  vec3 glow=vec3(.064,.75,.72)*(.59+.39*wave+charge*.89);
  float side=sign(xy.x+xy.y);
  float progress=fract(sec*.91+.147*side);
  float s=12.+progress*17.;
  float w=19.55-.347*s;
  float spark=glint(xy*64.,.5*vec2(s*side-w,s*side+w),.79);
  spark*=smoothstep(.0,.13,progress)*(1.-smoothstep(.77,.99,progress));
  return deep+glow*strength*strength+vec3(.035,.127,.097)*strength
    +vec3(.87,1.28,1.12)*spark*(1.48+.6*charge);
}`;
