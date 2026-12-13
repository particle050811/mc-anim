import { novaBearing, returnLight } from './耀变.ts';
import { Plasma } from './炽核.tsx';
import { WorldPrisms } from './实景叠层.tsx';
import { pillarDuration,worldReveal } from './彩柱.tsx';
import { useThree } from '@react-three/fiber';
import type { ReactNode } from 'react';
import * as T from 'three';
import { smoothstep } from '@engine/core/数学.ts';
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { useBlockGlow, useSelfLight } from '@engine/light/光照配比.ts';
import { useHeightFog } from '@engine/light/高度雾.ts';
import { Clouds } from './体积云.tsx';
import { EclipseRemnants, dawnSlope, eclipseDay } from './日蚀残片.tsx';
import { AetherField } from './天境群岛.tsx';
import { BreakableWorld } from './大地崩解.tsx';
import { useBlockTextureAnimation, type AnimatedBlockTexture } from '@engine/voxel/贴图动画.ts';
import fire from 'asset:贴图/方块动画/minecraft/block/fire_0';
import flame from 'asset:贴图/方块动画/minecraft/block/fire_1';
import { Stage, Sky } from './星幕.tsx';
import { anchor, placeHeaven, dawnBearing, domainView, endTerrainVisible, type Realm } from './地形.ts';

type Frame = { realm: Realm; sec: number };

const endSky = /* glsl */ `
void main() {
  vec3 d = normalize(direction);
  float haze = exp(-abs(d.y + .035) * 5.);
  vec3 voidColor = vec3(.015,.003,.033) + .24 * cosmos(d);
  gl_FragColor = vec4(voidColor + haze * vec3(.11,.028,.156), 1.);
}`;

const netherSky=/* glsl */ `
void main(){
  vec3 d=normalize(direction);
  vec3 below=vec3(.0022,.0009,.0064)+.066*cosmos(d);
  float fire=exp(-abs(d.y-.017)*6.);
  vec3 sky=vec3(.126,.011,.004)*smoothstep(-.16,.1,d.y);
  float summit=1.-smoothstep(-.99,-.74,time);
  vec3 heat=below+sky+fire*vec3(.21,.033,.01);
  float horizon=exp(-max(.0,d.y)*17.);
  vec3 ash=vec3(.180,.039,.021)*horizon+vec3(.21,.039,.019)*(1.-horizon)*(.31+.69*dust(d.xz*8.5));
  gl_FragColor=vec4(mix(heat,ash,summit),1.);
}`;

const glimpse=/* glsl */ `
  if(heaven>.5 && time>2.1){
    // 向下看先见深靛色，沿同一方向逐渐看出云下的赤金色天边。
    float open=smoothstep(2.13,4.19,time);
    float sinking=smoothstep(4.08,5.32,time);
    // 由主世界 4.60 秒的日心坐标反投到本镜 5.35 秒，让破云光接住前景坠岛。
    float rising=dot(d,normalize(vec3(-.224725,.363943,-.903905)));
    float pale=pow(max(.0,rising),11.);
    float line=exp(-abs(d.y+.015)*6.1);
    vec3 down=mix(vec3(.009,.024,.074),vec3(.229,.079,.094),sinking);
    vec3 upper=mix(vec3(.169,.086,.134),vec3(.038,.026,.074),smoothstep(.03,.8,d.y));
    vec3 farSky=mix(down,upper,smoothstep(-.28,.18,d.y));
    farSky+=vec3(.293,.113,.04)*line*(.58+.42*wisp);
    farSky+=vec3(.52,.18,.042)*pale*(.37+.63*sinking);
    farSky+=vec3(.038,.017,.057)*smoothstep(.3,.86,wisp);
    // 下降到云底后，沿用主世界的暗紫天光。太阳仍由切镜后原有的方日与余壳给出。
    float returning=smoothstep(4.47,5.33,time);
    vec3 dusk=mix(vec3(.138,.045,.130),overcast,smoothstep(-.027,.128,d.y));
    dusk+=vec3(.105,.018,.009)*pale*(.36+.64*wisp);
    // 在岛群下方看见下层积云的阴影和将被穿透的红光，接近地面时沿用这片云的色温。
    vec2 cloudUv=vec2(d.x,d.z)/max(.19,.18-d.y);
    float ash=field(cloudUv*1.38+vec2(.17*time,.037*time));
    float smoke=field(cloudUv*3.7+vec2(ash*3.,-.08*time));
    float rift=pow(max(.0,.76*ash+.41*smoke),2.);
    float tide=exp(-abs(d.y+.27+.094*ash)*6.);
    vec3 emberSky=mix(vec3(.016,.003,.028),vec3(.157,.034,.092),rift*1.37);
    emberSky+=vec3(.48,.073,.032)*tide*rift;
    dusk=mix(dusk,emberSky,smoothstep(.0,.137,-d.y));
    c=mix(c,mix(farSky,dusk,returning),open);
  }
`;

const daySky = /* glsl */ `
uniform float clearSky, heaven, floorAngle, chartReveal, superheat;
void main() {
  vec3 d = normalize(direction);
  if(chartReveal<=0.){gl_FragColor=vec4((.16*cosmos(d)+vec3(.002,.003,.012))*smoothstep(-3.15,-3.005,time),1.);return;}
  vec3 sun = normalize(mix(vec3(${novaBearing.join(',')}),vec3(.44,.31,-.85),heaven));
  float above = smoothstep(-.08,.8,d.y);
  vec3 horizon = mix(vec3(.76,.55,.36),vec3(.55,.74,.94),heaven);
  vec3 zenith = mix(vec3(.011,.147,.435),vec3(.053,.52,.81),heaven);
  vec3 day = mix(horizon, zenith, sqrt(above));
  day=mix(day,vec3(.017,.18,.49),smoothstep(.03,.88,-d.y)*heaven);
  float wisp = dust(3.2 * d.xz / (.32 + abs(d.y)) + vec2(time * .018,0.));
  vec3 overcast = mix(vec3(.115,.033,.092),vec3(.033,.02,.066),above);
  overcast += vec3(.24,.038,.045) * smoothstep(.39,.81,wisp);
  day += vec3(.21,.18,.13) * smoothstep(.43,.78,wisp);
  day=mix(day,mix(vec3(.86,.53,.277),vec3(.013,.15,.49),smoothstep(-.05,.41,d.y)),.76*(1.-heaven));
  vec3 c = mix(overcast,day,clearSky);
  float facing = max(dot(d,sun),0.);
  vec3 right = normalize(cross(sun,vec3(0.,1.,0.)));
  vec3 up = cross(right,sun);
  vec2 arc=vec2(dot(d,right),dot(d,up));
  float edge=max(abs(arc.x),abs(arc.y));
  // 将视线投到垂直日心的平面。方日的半高与半宽沿用实距全食的视直径，边缘以像素足迹过渡。
  vec2 p=arc/(max(.1,facing)*${dawnSlope});
  float r=max(abs(p.x),abs(p.y));
  float aa=max(.0015,.62*fwidth(r));
  float face=1.-smoothstep(1.-aa,1.+aa,r);
  float edgeWidth=max(.001,fwidth(edge));
  if(heaven>.5){
    float disc=step(.9,facing)*(1.-smoothstep(.047,.047+edgeWidth,edge));
    float veil=exp(-max(edge-.046,0.)*21.)*step(.89,facing);
    c+=vec3(1.,.76,.39)*(pow(facing,23.)*.26+veil*.39+disc*5.2);
  } else if(time>4.2 && facing>.48){
    // 用方日半边长量距离。高亮从日心往外走，早期的金红日面低于泛光门槛，留出残片的暗部。
    float radius=length(p);
    float first=smoothstep(4.2,4.86,time);
    float amber=smoothstep(4.63,6.49,time);
    float clear=smoothstep(6.34,7.94,time);
    float settle=smoothstep(7.61,9.1,time);
    float distanceToEdge=max(r-1.,0.);
    float limb=min(1.,.54*r*r+.23*dot(p,p));
    vec3 source=mix(vec3(1.055,.31,.059),vec3(1.482,.788,.236),amber);
    source+=vec3(.46,.425,.47)*clear;
    source-=(vec3(.25,.114,.029)+vec3(.17,.256,.171)*clear)*limb;

    // 左上和右下的壳片遮掉两片日芒。破口张开时薄云先受光，散射在镜头回落时渐退。
    vec2 bearing=p/max(.9,radius);
    float left=smoothstep(.64,.92,dot(bearing,vec2(-.966,.259)))*(1.-smoothstep(5.93,7.03,time));
    float rightShadow=smoothstep(.71,.96,dot(bearing,vec2(.848,-.53)))*(1.-smoothstep(6.18,7.26,time));
    float channel=(1.-.9*left)*(1.-.93*rightShadow);
    float haze=smoothstep(.25,.76,wisp);
    float scatter=field(bearing*(4.3+1.1*amber)+p*.19+vec2(.34*time,.19*haze));
    float broken=smoothstep(.37,.87,scatter)*(.31+.69*haze);
    float shafts=channel*broken*exp(-.31*distanceToEdge)*(.65+.35*amber)*(1.-.89*clear);
    float envelope=first*smoothstep(.48,.92,facing);
    float glow=exp(-1.31*distanceToEdge)*(.24+.18*clear)+exp(-.33*radius)*(.14+.22*clear);
    vec3 sunTint=mix(vec3(1.,.25,.06),vec3(1.,.675,.31),clearSky);
    // 大气散射随视线与日心的夹角变化，保持远景暖色范围和太阳本体的视角各自独立。
    float air=exp(-6.7*length(arc))*(.54+.46*haze);
    c+=sunTint*envelope*(glow+shafts*.21+air*(.155+.34*clear));
    // 云下的长光留在山脊上方，低处由原有地平雾接管。
    float bank=exp(-8.1*abs(d.y-.161))*(.37+.63*haze);
    c+=vec3(.317,.142,.035)*bank*envelope*clear*(1.-.23*settle);
    c=mix(c,source,first*face);
  }
  if(superheat>.0){
    float diff=exp(-.98*length(arc))*(.73+.34*wisp);
    c+=vec3(.49,.146,.023)*superheat*diff;
  }
  // 贯穿世界后能透过基岩的断口看见虚空，天底不受日出增亮。
  vec3 abyss=vec3(.00092,.00131,.0052)+cosmos(d)*mix(.062,.16,heaven);
  // 远山外缘融进同色雾，只在能向下看穿岩层的位置露出星空。
  vec3 mist=mix(vec3(.138,.045,.130),vec3(.751,.578,.432),clearSky);
  mist=mix(mist,vec3(.98,.373,.114),superheat*.67);
  float hazeLimit=max(.001,floorAngle);
  float corridor=smoothstep(hazeLimit*.67,hazeLimit*1.02,-d.y);
  c=mix(mist,c,max(heaven,smoothstep(-.027,.128,d.y)));
  c=mix(c,abyss,corridor*(1.-heaven));
  ${glimpse}
  if(chartReveal<1.)c=mix(.16*cosmos(d)+vec3(.002,.003,.012),c,chartReveal);
  gl_FragColor = vec4(c,1.);
}`;

const fires: AnimatedBlockTexture[] = [
  { name: 'minecraft:block/fire_0', strip: fire, frames: Array.from({ length: 32 }, (_, i) => (16 + i) % 32) },
  { name: 'minecraft:block/fire_1', strip: flame },
];

function Lava({sec}:{sec:number}) {
  // 两套火焰序列均为 32 刻，过场负秒前移完整一圈，避免负余数。
  useBlockTextureAnimation(fires,sec<0 ? sec+32/20 : sec);
  return null;
}

type Atmosphere = { sky: string; ground: string; fill: number; key: string; direct: number; dir: V3; fog: string; near: number };
const light: Record<Realm, Atmosphere> = {
  nether: { sky: '#ffc3a5', ground: '#ff5f28', fill: 1.55, key: '#ff9a5a', direct: 2.8, dir: [-6, 5, -3], fog: '#762416', near: 37 },
  end: { sky: '#cab3ff', ground: '#a56ad4', fill: .85, key: '#ffeab9', direct: 1.27, dir: [4, 5, 7], fog: '#602574', near: 58 },
  sky: { sky: '#d1f2ff', ground: '#88b9cb', fill: 1.53, key: '#ffe4a9', direct: 3.6, dir: [.44, .31, -.85], fog: '#6c9fc7', near: 92 },
  earth: { sky: '#bfb5f6', ground: '#694457', fill: 1.05, key: '#ffa790', direct: 1.9, dir: dawnBearing, fog: '#683c65', near: 68 },
};

function Landscape({ realm, sec, children }: Frame & { children: ReactNode }) {
  const camera = useThree((s) => s.camera) as T.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const view = realm==='sky'?null:domainView(realm, sec);
  const ratio=size.width/size.height;
  if(!view)placeHeaven(camera,ratio,sec);
  // VoxelWorld 在 React 渲染时就挑区段。等 useFrame 才摆相机会拿上一帧的视锥。
  const center = view?view.place(camera,ratio):gameToScene(anchor(realm));
  const farM=view?.farM??2600;
  const stage = anchor(realm);
  const [x, y] = gameToScene(stage);
  const earth = realm === 'earth', heaven = realm === 'sky', nether = realm === 'nether';
  const scanning=earth&&sec<0;
  const chartTime=sec+pillarDuration;
  const reveal=scanning?worldReveal(chartTime):1;
  const day = earth ? eclipseDay(sec) : 0;
  const tone = light[realm];
  const heat=earth?returnLight(sec):0;
  const lighting:V3=earth&&sec>=4.6?novaBearing:tone.dir;
  const tint = (dusk: string, dawn: string) => new T.Color(dusk).lerp(new T.Color(dawn), day);
  const fog = tint(tone.fog, '#e1c8b0');
  // 基岩顶的远面沉入灰烬，俯冲穿岩时恢复洞内原能见度。
  const crown=nether?1-smoothstep(-.99,-.74,sec):0;
  if(crown>0)fog.lerp(new T.Color('#76372a'),crown);
  // 旧高空蓝雾会把远处残骸涂成整块青色，降到下层云海时同步过渡到血月后的暗紫。
  if(heaven&&sec>3.68)fog.lerp(new T.Color(light.earth.fog),smoothstep(3.68,5.28,sec));
  if(heat>0)fog.lerp(new T.Color(.98,.373,.114),heat*.67);
  if(scanning)fog.lerp(new T.Color(0x04051c),1-reveal);
  useBlockGlow(nether ? 1.72 : .73);
  useSelfLight(nether ? .034 : .081);
  useHeightFog(heaven ? { start: stage[1] - 111, halfLife: 36, density: .0014 } : { start: 0, halfLife: 1, density: 0 });

  // 仰看日光的最后一镜要把画角外的山脊也留在雾后，不能在光轴距离处截断斜向视线。
  const fogRange=realm==='end'&&sec<0?Math.max(farM,(camera.position.y-stage[1])*1.94)
    :earth?farM-209*smoothstep(1.83,3.37,sec)-283*smoothstep(2.48,3.92,sec):farM;
  const fogStart=T.MathUtils.lerp(Math.max(tone.near,(fogRange-210)*(earth?.61:.73)),7.5,crown);
  const fogEnd=T.MathUtils.lerp(fogRange*.98,62,crown);
  return <>
    <fog attach="fog" args={[fog,fogStart,fogEnd]} />
    {nether ? <Sky sec={sec} fragment={netherSky}/> : realm === 'end' ? <Sky sec={sec} fragment={endSky} />
      : <Sky sec={sec} fragment={daySky} params={{ superheat:heat,chartReveal:reveal,clearSky: heaven ? 1 : day, heaven: heaven ? 1 : 0, floorAngle:(camera.position.y-stage[1]+174)/farM }} />}
    {earth&&sec>6.95&&<Plasma view="ground" age={sec}/>}
    <hemisphereLight args={[tint(tone.sky, '#c2e4ff'), tint(tone.ground, '#8f9467'), tone.fill + .58 * day]} />
    <directionalLight color={tint(tone.key, '#ffedbe')} intensity={tone.direct + day * 4.85} position={lighting} />
    <directionalLight color={nether ? '#a3c2ff' : '#dbebff'} position={[3, 2, -4]} intensity={nether ? .66 : .56} />
    {nether && <Lava sec={sec}/>}
    {earth&&<EclipseRemnants sec={sec}/>}
    {realm!=='sky'&&view&&reveal>0 && (realm!=='end' || endTerrainVisible(sec)) && <BreakableWorld realm={realm} sec={sec} view={view} center={center}
      clearPlants={earth ? [[x-5.5,y-5.5,x+5.5,y+5.5]] : undefined}/>}
    <group position={stage}>
      {scanning&&<WorldPrisms sec={chartTime}/>}
      {heaven&&<AetherField sec={sec}/>}
      {heaven&&sec>2.39&&<Clouds mode="below" sec={sec} origin={stage}
        bottom={-1050} thickness={163} day={.48} light={[-.224725,.363943,-.903905]} alpha={.11*smoothstep(2.39,4.08,sec)}/>}
      {(heaven || earth && sec>-1.3) && <Clouds mode={heaven?'sky':'earth'} sec={sec} origin={stage}
        bottom={heaven?-137:549} thickness={heaven?48:154} light={lighting} day={heaven?1:day} alpha={heaven?.093-.082*smoothstep(2.8,4.02,sec):.77*smoothstep(-1.3,-.65,sec)} />}
      {children}
    </group>
  </>;
}

export function Domain({ realm, sec, children }: Frame & { children: ReactNode }) {
  const hot=smoothstep(1.398,1.52,sec)*(1-smoothstep(1.82,2.28,sec));
  const ending=realm==='earth'?smoothstep(4.55,6.46,sec)*(1-smoothstep(6.95,8.38,sec)):0;
  const exposure=(realm==='sky'?.85:.98)*(1-hot*(realm==='earth'?.42:.29))*(1-ending*.26);
  const t=sec-1.4;
  const blast=-.053*Math.exp(-(((t-.072)/.067)**2));
  const approach=realm==='end'?-.015*smoothstep(-3.1,-1.86,sec)*(1-smoothstep(-1.77,-.81,sec)):0;
  const retreat=.028*smoothstep(1.79,2.17,sec)*(1-smoothstep(2.24,2.83,sec));
  // 贴镜前锋仍按血月末段快门延续，随星图显影回到实景。其他维度保持各自的参数。
  const age=sec+pillarDuration;
  const relay=realm==='earth'?1-smoothstep(0,.145,age):0;
  const sweep=-.046*Math.exp(-(((age+.06)/.18)**2))*relay;
  return <Stage optics={{shutter:blast+approach+retreat+sweep,falloff:.46+.01*relay,centre:[.5-.01*relay,.455+.025*relay]}}
    strength={(realm === 'sky' ? .22 : .29)*(1-hot*.55)+ending*.21+.07*relay} exposure={exposure+.02*relay}>
    <Landscape realm={realm} sec={sec}>{children}</Landscape>
  </Stage>;
}
