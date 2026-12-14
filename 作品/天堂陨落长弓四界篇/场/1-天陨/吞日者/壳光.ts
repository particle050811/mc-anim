// 岩层随几何转动。遮蔽和色带取静止格，太阳、贯穿线与透出的热光取运动后的三维位置。
import { lunarReflection } from '../近月光迹.tsx';
import { contact, rupture } from '../轨道.ts';
import { plasmaDrift } from '../贯月航迹.ts';
import { extent, material, step } from './造型.ts';

const shared = /* glsl */ `
uniform float age,sec,crimson;
uniform vec3 entry;
varying vec3 rest,world,face,eye,cellNormal;
varying vec3 buried;
varying vec4 state;
varying vec2 surfaceInfo;
const float contactAge=${contact-rupture};
const float block=${step};
const float land=${material.land}.0,section=${material.section}.0,root=${material.root}.0;
const float chitin=${material.chitin}.0,nerve=${material.nerve}.0,crown=${material.crown}.0;
`;

export const carapaceVertex = shared + /* glsl */ `
attribute vec4 panel,parcel;
attribute vec3 slope;
uniform highp sampler2D poses;
vec3 turn(vec4 q,vec3 v) { return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void main(){
  int row=int(parcel.z+.5);
  vec4 rotation=texelFetch(poses,ivec2(0,row),0);
  vec4 shift=texelFetch(poses,ivec2(1,row),0);
  state=texelFetch(poses,ivec2(2,row),0);
  state.x=age-state.x;
  surfaceInfo=vec2(parcel.w,shift.w);
  float side=sign(panel.w),axis=abs(panel.w);
  cellNormal=side*(axis<1.5?vec3(1,0,0):axis<2.5?vec3(0,1,0):vec3(0,0,1));
  vec2 q=position.xy*parcel.xy*vec2(side,1.);
  rest=panel.xyz+(axis<1.5?vec3(0.,q):axis<2.5?vec3(q.y,0.,q.x):vec3(q,0.));
  world=turn(rotation,rest)+shift.xyz;
  face=turn(rotation,normalize(mix(cellNormal,slope,.81)));
  buried=turn(rotation,-rest);
  eye=-(modelViewMatrix*vec4(world,1.)).xyz*mat3(modelViewMatrix);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
}`;

// 寄生区使用 SRP 的寄染木与瘢痕木原图。行星表面的小格为分级地形，不把一个方格当成单个游戏方块。
export const carapacePixel=shared+lunarReflection+/* glsl */`
precision highp sampler3D;
uniform sampler3D vapour;
uniform sampler2D scarTex,barkTex,atlas;
uniform vec3 waveAxis;
float sat(float f){return clamp(f,0.,1.);}
float grain(vec3 q){return textureLod(vapour,(q+.5)/64.,0.).x;}
const int side=${extent};
vec2 plane(vec3 p,vec3 a){
  return a.x>.5?p.yz:a.y>.5?p.zx:p.xy;
}
vec4 mapAt(vec3 p,out float edge){
  vec3 a=abs(p);
  int i=a.z>=max(a.x,a.y)?2:(a.x>=a.y?0:1);
  int index=i+(p[i]<0.?3:0);
  vec2 coord=i==2?p.xy:i==0?p.yz:p.zx;
  ivec2 uv=clamp(ivec2(floor(coord/block))+side/2,ivec2(0),ivec2(side-1));
  vec4 chart=texelFetch(atlas,uv+ivec2(0,index*side),0);
  float packedEdge=floor(chart.a*255.+.5);
  vec2 cut=vec2(mod(floor(packedEdge/64.),2.),step(128.,packedEdge));
  vec2 st=fract(coord/block)+2.*(1.-cut);
  edge=min(st.x,st.y);
  chart.a=mod(packedEdge,64.)/63.;
  return chart;
}
void main(){
  float kind=surfaceInfo.x,heat=surfaceInfo.y;
  vec3 n=normalize(face),view=normalize(eye);
  vec3 key=normalize(vec3(-.86,.67,.29));
  vec3 cold=normalize(vec3(.94,.36,-.34));
  vec3 p=rest-.043*block*cellNormal;
  vec3 cell=floor(p/block);
  vec3 sub=floor(p/block*4.);
  vec3 micro=floor(p/block*12.);
  float edge;
  vec4 chart=mapAt(p,edge);
  float detail=1.-smoothstep(.0017,.008,length(fwidth(rest)));
  float f=grain(cell+4.);
  float d=mix(.5,grain(sub+7.),.37+.63*detail);
  float g=grain(micro);
  float rock=.61+.49*f+.37*(d-.5)+.21*detail*(g-.5);
  vec2 uv=plane(p,abs(cellNormal));
  vec3 scar=texture2D(scarTex,fract(uv*13.14)).rgb;
  vec3 bark=texture2D(barkTex,fract(uv*8.94)).rgb;
  float local=state.x, seed=state.y, channel=state.z;
  float hit=age-contactAge;
  float unbroken=1.-smoothstep(.0,.17,local);
  float ao=mix(1.,ceiling(p,cellNormal),unbroken);
  float shadow=visibility(world,n,sec,age);
  float direct=max(0.,dot(n,key));
  float blue=max(0.,dot(n,cold));
  float sideLight=smoothstep(-.26,.85,dot(normalize(p),key));
  float high=smoothstep(-.38,.78,dot(normalize(p),cold));
  float relief=chart.r;
  float infected=chart.g;
  float red=chart.b;
  float vein=smoothstep(.43,.87,red+.21*(d-.5));
  float pulse=.52+.48*cos(4.06*sec-8.*length(rest)+9.*red+1.76*relief);
  float rim=chart.a;
  vec3 stone=mix(vec3(.082,.058,.064),vec3(.409,.314,.298),relief);
  stone+=vec3(.219,.203,.183)*rim;
  vec3 hive=mix(vec3(.023,.009,.011),vec3(.181,.023,.033),red);
  hive+=vec3(.151,.012,.009)*vein*rock;
  hive*=.66+1.03*bark.g+rock*.24;
  vec3 color=mix(stone,hive,smoothstep(.12,.82,infected+.25*red));
  vec3 light=vec3(0.);
  float tissue=smoothstep(.21,.71,infected);
  float emission=vein*(.31+.69*pulse)*tissue;
  if(kind==section){
    color=mix(vec3(.043,.024,.022),vec3(.167,.088,.07),f*.39+d*.61);
    emission=0.;
  }else if(kind==root){
    color=vec3(.014,.009,.011)+bark*.26;
    emission=0.;
  }else if(kind==chitin){
    color=mix(vec3(.087,.057,.052),scar,.27+.25*d);
    emission=0.;
  }else if(kind==nerve){
    color=vec3(.27,.002,.013);
    emission=.58+.71*pulse;
  }else if(kind==crown){
    float plate=.29+.71*max(0.,dot(n,normalize(vec3(-.38,.67,.85))));
    color=vec3(.104,.126,.009);
    light+=vec3(.414,.483,.019)*(.48+.69*d)*(.32+.68*plate)*(.29+.67*pulse)*unbroken;
    emission=0.;
  }
  // 星体的明暗分界跨越多座陨坑。日照侧露出原岩，夜面只留下活跃节点与冷反光。
  vec3 sunColor=vec3(2.43,1.13,.76);
  float noon=direct*(.071+.929*shadow)*(.14+1.36*sideLight);
  float ambient=(.19+.33*sideLight)*(.53+.47*ao);
  vec3 skyLight=vec3(.19,.28,.53)*blue*high*(.33+.41*ao);
  light+=color*rock*(sunColor*noon*(.36+.64*ao)+skyLight+vec3(1.,.83,.94)*ambient);
  light+=vec3(.004,.008,.021)*blue*high*ao;
  light+=vec3(.46,.026,.011)*emission*(.13+.87*ao)*unbroken*rock;
  light+=vec3(.12,.015,.009)*tissue*red*unbroken*(.24+.76*sideLight);
  light+=arrowReflection(world,n,view,ao,.17);
  if(crimson>0.)light*=vec3(1.+crimson,.82,.81);

  if(hit>=0.){
    vec3 delta=rest-entry;
    float depth=dot(delta,waveAxis);
    float radius=length(delta-depth*waveAxis);
    vec3 origin=waveAxis*(${plasmaDrift}*max(0.,age));
    vec3 ray=origin-world;
    float inward=max(0.,dot(n,normalize(ray)));
    float cavity=kind==section?1.:0.;
    float shock=hit-.095*max(0.,depth)-.296*radius;
    float pressure=exp(-41.*abs(shock))*(1.-smoothstep(.02,.24,local));
    float pulseTime=age-.097*radius;
    float flash=smoothstep(-.012,.022,pulseTime)*(1.-smoothstep(.043,.154,pulseTime));
    float plume=smoothstep(-.037,.033,local)*(1.-smoothstep(.062,.18,local));
    float opened=smoothstep(-.03,.12,local);
    // 裂开的断面有层次连续的热带。角落的厚壳留黑，深部熔层随翻滚才露出来。
    vec4 stratum=textureLod(vapour,cell*.053,0.);
    vec4 fold=textureLod(vapour,cell*.147+.031*stratum.yzw,0.);
    float radius3=max(abs(p.z),max(abs(p.x),abs(p.y)));
    float core=1.-smoothstep(.369,.793,radius3+.19*(stratum.z-.5));
    float buriedFace=smoothstep(-.39,.64,dot(n,normalize(buried)));
    float fracture=1.-smoothstep(.011,.087,abs(stratum.r+.29*(fold.r-.5)+.124*(f-.5)-.49));
    float pocket=smoothstep(.33,.76,stratum.g*.69+.26*fold.g+.13*f);
    float contour=fracture*(.25+.75*pocket)+.17*smoothstep(.71,.96,f);
    float lava=cavity*core*(.23+.77*buriedFace)*(.18+.61*pocket+.11*f+.84*contour);
    float inner=smoothstep(-.15,.94,dot(normalize(buried),normalize(ray)));
    float fire=heat*((.036+.35*lava+.15*contour)*inward+.12*contour*buriedFace);
    float charcoal=max(.72*opened,smoothstep(.005,.086,shock)*(1.-smoothstep(.126,.47,radius)));
    vec3 ash=vec3(.006,.004,.009)*rock+vec3(.087,.037,.021)*noon*rock+vec3(.029,.038,.073)*blue*blue*rock;
    ash*=.49+.51*shadow;
    light=mix(light,ash,.97*charcoal);
    light+=vec3(.19,.71,1.18)*pressure*exp(-2.86*radius)*(.15+.85*direct);
    // 从开裂的一侧照亮格边。表皮先局部烧红，岩块分开后只让炉光从凹凸的内壁漏出来。
    float fresh=smoothstep(-.21,.017,local)*(1.-smoothstep(.012,.127,local));
    float split=.131+.27*smoothstep(-.13,.013,local)+.32*(f-.5)+.26*(d-.5);
    float aliasing=.086+.29*(1.-detail);
    float fissure=1.-smoothstep(split-aliasing,split+aliasing,edge);
    float hotEdge=smoothstep(.13,.72,fold.g*.73+.39*stratum.x+.32*(d-.5));
    float fault=kind==land?fissure+.29*exp(-3.17*edge):0.;
    float stem=fault*smoothstep(-.066,.114,shock)*fresh;
    float insulated=1.-.73*channel;
    float towards=smoothstep(.02,.81,inward);
    light+=mix(vec3(1.17,.084,.007),vec3(3.97,1.19,.216),hotEdge)*stem*(.23+.68*rock+.43*flash);
    float heatedFault=plume*hotEdge*(.117+.54*inward)*(.27+.73*core);
    light+=vec3(2.43,.57,.091)*cavity*heatedFault*insulated;
    light+=vec3(2.14,.483,.048)*plume*(.027+.49*contour)*(.03+.38*cavity+.77*towards)*insulated;
    light+=vec3(2.42,.58,.104)*fire*(.22+.78*cavity)*insulated;
    light+=vec3(.45,.029,.002)*heat*(.019+.11*contour+.064*towards);
    light+=vec3(.19,.063,.037)*flash*rock*(.11+.63*ao)*(.37+.56*towards)*insulated;
    float furnace=smoothstep(.014,.169,age)*(1.-smoothstep(.26,1.18,age));
    float backLight=(.14+.86*inner)*(.17+.53*towards+.3*buriedFace);
    float burn=insulated*heat*lava*(.49+furnace)*(.33+.67*backLight);
    light+=mix(vec3(2.24,.22,.014),vec3(3.36,1.52,.42),smoothstep(.08,.87,burn))*burn;
    // 熔体翻出后从外向内冷却。细砂先暗，厚岩的内壁保留较长的红热带，外壳仍是炭黑。
    float bulk=state.w;
    float cooling=smoothstep(.46,.81,age)*(1.-smoothstep(.79+.30*seed,1.26+.72*bulk+.19*seed,local));
    vec4 reservoir=textureLod(vapour,(cell+.5)/812.+.14,0.);
    vec4 veinField=textureLod(vapour,(cell+.5)/314.+.019*reservoir.yzw+.51,0.);
    float rockBand=reservoir.r+.389*(veinField.r-.5)+.062*(fold.r-.5);
    float lode=1.-smoothstep(.018,.077,abs(rockBand-.454));
    float pool=smoothstep(.443,.78,reservoir.b+.53*(veinField.g-.5));
    float ember=cavity*cooling*(.28+.72*bulk)*(.18+.82*core)*(.11+.89*buriedFace)*insulated;
    float scarHeat=ember*(.24+.76*seed)*(.082*pool+.044*lava+lode*(.13+.49*pool));
    light+=mix(vec3(1.32,.074,.008),vec3(2.39,.47,.061),lode*pool)*scarHeat;
    float reflected=furnace*(.31+.69*seed)*backLight*(.03+.61*towards)/(1.+.39*dot(ray,ray));
    light+=vec3(2.39,.83,.267)*reflected*rock;
    light+=vec3(.11,.42,.98)*channel*heat*exp(-12.*max(local,0.))*(.15+.64*inward);
    light+=vec3(.018,.028,.055)*pow(1.-abs(dot(n,view)),3.)*opened*rock;
  }
  gl_FragColor=vec4(light*(1.-smoothstep(2.09,2.457,age)),1.);
}`;
