// 聚合那一段的星河：一整个旋涡星系绕着刀的轴转，每撞进一件部件荡开一圈涟漪，最后整条星河卷进刀里。
// 三层：九万颗星点（顶点着色器里算差速转动、收拢）、几层星云薄片、最外面一圈天幕；另有两圈放大的符文环，照刀上那两圈的意思画。
// 单位：盘面在 XZ 平面，轴是 +Y（刀立在轴上）。颜色是线性亮度，超过 1 的交给镜头泛光。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { gaussian, mulberry32 } from '@engine/core/数学.ts';

const rim = 17;
/** 旋臂：对数螺线，两条主臂 */
const twist = 3.3, inner = 0.7;
const count = 90000;

const starField = () => {
  const rand = mulberry32(90417), polar = new Float32Array(count * 4), look = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const core = i < count * 0.1, loose = rand() < 0.26;
    let r: number, a: number, h: number;
    if (core) { r = 1.25 * rand() ** 1.5; a = rand() * Math.PI * 2; h = gaussian(rand) * 0.34 * Math.max(0.12, 1 - r / 1.8); }
    else {
      do r = inner - Math.log(1 - rand()) * 3.6; while (r > rim);
      a = loose ? rand() * Math.PI * 2 : (rand() < 0.5 ? 0 : Math.PI) + twist * Math.log(r / inner) + gaussian(rand) * (0.16 + 0.55 / (1 + r * 0.5));
      h = gaussian(rand) * (0.05 + 0.014 * r);
    }
    const u = rand(), bright = rand() ** 9, warm = core ? 1 - r / 1.6 : 0;
    // 核心偏金，旋臂青蓝，外沿发紫，臂上零星几颗粉的
    const cool = u < 0.07 ? [1.5, 0.36, 0.86] : u < 0.5 ? [0.34, 0.86, 1.5] : u < 0.8 ? [0.72, 0.9, 1.35] : [0.62, 0.38, 1.4], gold = [1.5, 1.04, 0.62], edge = Math.min(1, r / 13);
    for (let k = 0; k < 3; k++) look[i * 4 + k] = (cool[k]! * (1 - warm) + gold[k]! * warm) * (core ? 0.05 + 0.5 * bright : 0.18 + 2.3 * bright) * (1 - 0.45 * edge);
    look[i * 4 + 3] = 0.011 + 0.02 * rand() ** 3 + 0.05 * bright;
    polar.set([r, a, h, rand()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('polar', new THREE.BufferAttribute(polar, 4));
  g.setAttribute('look', new THREE.BufferAttribute(look, 4));
  return g;
};

const turning = /* glsl */ `
uniform float spin, gather, reveal;
uniform vec2 ripples[6];
float omega(float r){ return 1.9/(.55+.55*r); }
/** 第几圈的星收了几成：里面的先走 */
float pulled(float r){ return smoothstep(0.,1.,clamp(gather*1.5-r/${rim.toFixed(1)}*.5,0.,1.)); }
/** 正中留一只暗的眼：刀在那儿一件件接起来，背后不能亮 */
float eye(float r){ return mix(.12,1.,smoothstep(.5,2.9,r)); }
float rippled(float r){ float w=0.; for(int i=0;i<6;i++){ float d=(r-ripples[i].x)/(.3+.09*max(ripples[i].x,0.)); w+=ripples[i].y*exp(-d*d); } return w; }
`;
const starVertex = /* glsl */ `
attribute vec4 polar, look;
uniform float dots;
varying vec3 tint;
${turning}
void main(){
  float r=polar.x, g=pulled(r), w=rippled(r), a=polar.y+spin*omega(r)+6.5*g*g;
  float rr=mix(r,.05+.1*polar.w,g), h=mix(polar.z+.16*w*(polar.w-.3),(polar.w*2.-1.)*2.2,g*g);
  vec4 mv=modelViewMatrix*vec4(rr*cos(a),h,rr*sin(a),1.);
  gl_Position=projectionMatrix*mv;
  float z=-mv.z, size=look.w*(1.+.8*w)*dots/max(z,.02), seen=clamp(size/1.6,0.,1.);
  gl_PointSize=clamp(size,1.6,dots*.05);
  tint=look.rgb*eye(rr)*seen*seen*reveal*(1.+1.5*w)*(1.-.72*g)*smoothstep(.25,1.1,z);
}`;
const starPixel = /* glsl */ `
varying vec3 tint;
void main(){
  vec2 d=gl_PointCoord*2.-1.;
  float k=dot(d,d);
  if(k>1.) discard;
  gl_FragColor=vec4(tint*(exp(-7.*k)+.18*(1.-k)*(1.-k)),1.);
}`;

const noise = /* glsl */ `
float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float value(vec3 p){
  vec3 c=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(c),hash(c+vec3(1,0,0)),f.x),mix(hash(c+vec3(0,1,0)),hash(c+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(c+vec3(0,0,1)),hash(c+vec3(1,0,1)),f.x),mix(hash(c+vec3(0,1,1)),hash(c+1.),f.x),f.y),f.z);
}
float clouds(vec3 p){ float s=0., a=.5; for(int i=0;i<6;i++){ s+=a*value(p); p=p*2.03+vec3(7.1,3.7,1.9); a*=.5; } return s; }
`;
const gasVertex = /* glsl */ `varying vec2 flat2; void main(){ flat2=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const gasPixel = /* glsl */ `
varying vec2 flat2;
uniform float level;
${turning}
${noise}
void main(){
  float g=pulled(length(flat2)), r=length(flat2)/max(1.-.96*g,.04);
  if(r>${rim.toFixed(1)}) discard;
  float a=atan(flat2.y,flat2.x)-spin*omega(r)-6.5*g*g, w=rippled(r);
  vec2 q=r*vec2(cos(a),sin(a));
  float n=clouds(vec3(q*.62,level*3.)), m=clouds(vec3(q*1.7+9.,level*5.+4.));
  float phase=a-${twist.toFixed(2)}*log(max(r,.02)/${inner.toFixed(2)}), wob=(n-.5)*1.5;
  float arm=pow(max(.5+.5*cos(2.*phase+wob),1e-4),2.6), lane=smoothstep(.62,1.,.5+.5*cos(2.*phase+wob+.95))*smoothstep(.36,.62,m);
  float body=exp(-r/4.6)*(1.-smoothstep(9.,${rim.toFixed(1)},r));
  vec3 cool=mix(vec3(.10,.42,.92),vec3(.34,.12,.78),smoothstep(3.,11.,r));
  vec3 c=cool*arm*(.25+1.5*m*n*2.)*body*1.5;
  c+=vec3(1.05,.16,.5)*arm*smoothstep(.60,.80,m)*body*1.6;
  c+=(vec3(1.5,.80,.36)*exp(-r*r/1.7)*.62+vec3(.42,.52,1.)*exp(-r/1.6)*.3)*(.2+.8*smoothstep(.2,1.1,r))*(.45+1.1*m);
  c*=1.-.82*lane*smoothstep(.8,2.2,r);
  c+=vec3(.4,.85,1.4)*w*(.12+.5*arm)*exp(-r/7.);
  gl_FragColor=vec4(c*.15*eye(length(flat2))*reveal*(1.-g),1.);
}`;

const skyVertex = /* glsl */ `varying vec3 ray; void main(){ ray=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
const skyPixel = /* glsl */ `
varying vec3 ray;
uniform float reveal, calm, keep;
${noise}
float points(vec3 d, float cells, float size){
  vec3 p=d*cells, c=floor(p); float s=0.;
  float pick=hash(c+cells);
  vec3 at=c+.25+.5*vec3(hash(c+1.7),hash(c+5.1),hash(c+9.3));
  float r=length(p-at);
  s=step(.86,pick)*exp(-r*r/(size*size))*(.3+2.4*pow(hash(c+3.3),9.));
  return s;
}
void main(){
  vec3 d=normalize(ray);
  float n=clouds(d*2.1+3.), m=clouds(d*4.6+vec3(n*1.4,8.,1.));
  float veil=smoothstep(.40,.78,n)*m;
  vec3 c=vec3(.0022,.0031,.0105)+mix(vec3(.018,.05,.16),vec3(.11,.028,.17),smoothstep(.38,.66,m))*veil*1.15;
  c+=vec3(.02,.11,.17)*pow(max(0.,1.-abs(d.y*.8+d.x*.45+(n-.5)*1.1)),7.)*m*calm;
  c+=(vec3(.8,.92,1.)*points(d,64.,.11)+vec3(1.,.82,.7)*points(d.zxy,37.,.075)*1.4+vec3(.55,.75,1.)*points(d.yzx,118.,.16)*.6);
  // 底色和二维那边一样，天幕从它里面亮起来；keep 是垫回中性映射压掉的那一截
  gl_FragColor=vec4(mix(vec3(.0021,.0012,.0048)+.0127*keep,c*max(reveal,1.),min(reveal,1.)),1.);
}`;

const ringVertex = /* glsl */ `varying vec2 at; varying float away; void main(){ at=position.xy; vec4 mv=modelViewMatrix*vec4(position,1.); away=-mv.z; gl_Position=projectionMatrix*mv; }`;
const ringPixel = /* glsl */ `
varying vec2 at;
varying float away;
uniform float turn, open, power;
uniform vec3 tint;
const float tau=6.2831853;
float hash1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float line(float d, float w){ float f=fwidth(d); return 1.-smoothstep(w,w+f*1.4,abs(d)); }
void main(){
  float r=length(at);
  if(r>1.02) discard;
  float a=atan(at.y,at.x), u=fract((a+turn)/tau), v=fract((a-turn*.7)/tau);
  float shown=smoothstep(0.,.02,open-fract(a/tau+.25)), head=exp(-abs(open-fract(a/tau+.25))*60.)*step(open,.999);
  float ink=line(r-.985,.0035)+line(r-.955,.0014)+line(r-.80,.0026)+line(r-.775,.0012)+line(r-.50,.0018);
  float tick=fract(u*72.), big=step(mod(floor(u*72.),6.),.5);
  ink+=(1.-smoothstep(.05,.09,abs(tick-.5)))*step(.955-.02-.035*big,r)*step(r,.985)*.8;
  // 环上一格一个字：五乘五、左右对称的点阵，像附魔台那种看不懂的字
  float cells=56.; vec2 cell=vec2(floor(v*cells),0.), g=vec2(fract(v*cells)*1.7-.35,(r-.842)/.072);
  if(g.x>0.&&g.x<1.&&g.y>0.&&g.y<1.){
    vec2 dot5=floor(g*5.); dot5.x=min(dot5.x,4.-dot5.x);
    ink+=step(.5,hash1(cell*7.3+dot5*1.9+3.))*.7;
  }
  // 里圈两个错开的三角
  for(int k=0;k<6;k++){
    float s=float(k)*tau/6.-turn*.35+(k>2?0.:.0);
    vec2 n=vec2(cos(s),sin(s));
    ink+=line(dot(at,n)-.3885,.0016)*step(r,.777)*.7;
  }
  // 离镜头太近的那一截淡掉，不然字放得比刀还大
  ink*=shown*smoothstep(3.5,6.5,away);
  gl_FragColor=vec4(tint*(ink*1.25+head*ink*4.)*power,1.);
}`;

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide } as const;
const gasLevels = [-0.34, -0.13, 0, 0.13, 0.34] as const;

export type Ripple = { /** 荡到多远 */ at: number; strength: number };
export type GalaxyProps = { /** 转了多少（差速：里圈快外圈慢） */ spin: number; /** 0～1 往刀里收 */ gather: number; reveal: number; ripples: readonly Ripple[]; /** 画布高（像素），星点按它定大小 */ height: number };
export const Galaxy: React.FC<GalaxyProps> = ({ spin, gather, reveal, ripples, height }) => {
  const made = useMemo(() => {
    const uniforms = { spin: { value: 0 }, gather: { value: 0 }, reveal: { value: 1 }, dots: { value: 1000 }, ripples: { value: Array.from({ length: 6 }, () => new THREE.Vector2(-9, 0)) } };
    const stars = new THREE.Points(starField(), new THREE.ShaderMaterial({ ...additive, uniforms, vertexShader: starVertex, fragmentShader: starPixel }));
    const sheet = new THREE.PlaneGeometry(rim * 2, rim * 2).rotateX(-Math.PI / 2);
    const gas = gasLevels.map((level) => {
      const mesh = new THREE.Mesh(sheet, new THREE.ShaderMaterial({ ...additive, uniforms: { ...uniforms, level: { value: level } }, vertexShader: gasVertex, fragmentShader: gasPixel }));
      mesh.position.y = level;
      return mesh;
    });
    for (const m of [stars, ...gas]) { m.frustumCulled = false; m.renderOrder = -20; }
    return { uniforms, stars, gas, sheet };
  }, []);
  useEffect(() => () => { made.stars.geometry.dispose(); (made.stars.material as THREE.Material).dispose(); made.sheet.dispose(); for (const m of made.gas) (m.material as THREE.Material).dispose(); }, [made]);
  const u = made.uniforms;
  u.spin.value = spin;
  u.gather.value = gather;
  u.reveal.value = reveal;
  u.dots.value = height;
  u.ripples.value.forEach((v, i) => v.set(ripples[i]?.at ?? -9, ripples[i]?.strength ?? 0));
  if (gather >= 1 || reveal <= 0) return null;
  return <>{[made.stars, ...made.gas].map((m, i) => <primitive key={i} object={m} />)}</>;
};

/** 天幕：深蓝紫的星云和远处的星 */
export const DeepSky: React.FC<{ reveal: number; calm?: number; /** 刚从二维接过来，暗部垫几成 */ keep?: number }> = ({ reveal, calm = 0, keep = 0 }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, uniforms: { reveal: { value: 1 }, calm: { value: 0 }, keep: { value: 0 } }, vertexShader: skyVertex, fragmentShader: skyPixel }));
    m.frustumCulled = false;
    m.renderOrder = -50;
    return m;
  }, []);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.reveal!.value = reveal;
  u.calm!.value = calm;
  u.keep!.value = keep;
  return <primitive object={mesh} />;
};

/** 一圈符文环：半径 1、躺在 XY 平面，外面套 group 摆位置和大小。open 0～1 绕一圈画出来 */
export const RuneRing: React.FC<{ turn: number; open: number; power: number; tint?: string }> = ({ turn, open, power, tint = '#7fd8ff' }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.06, 2.06), new THREE.ShaderMaterial({ ...additive, uniforms: { turn: { value: 0 }, open: { value: 0 }, power: { value: 1 }, tint: { value: new THREE.Color() } }, vertexShader: ringVertex, fragmentShader: ringPixel }));
    m.frustumCulled = false;
    m.renderOrder = -10;
    return m;
  }, []);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.turn!.value = turn;
  u.open!.value = open;
  u.power!.value = power;
  (u.tint!.value as THREE.Color).set(tint);
  return open > 0 && power > 0 ? <primitive object={mesh} /> : null;
};
