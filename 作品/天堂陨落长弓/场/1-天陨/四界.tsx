import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, type ReactNode } from 'react';
import * as T from 'three';
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { useBlockGlow, useSelfLight } from '@engine/light/光照配比.ts';
import { useHeightFog } from '@engine/light/高度雾.ts';
import { makeCloudMaterials, VanillaBlockCloud, type RGB } from '@engine/light/云/原版方块云.tsx';
import { BreakableWorld } from './大地崩解.tsx';
import { useBlockTextureAnimation, type AnimatedBlockTexture } from '@engine/voxel/贴图动画.ts';
import fire from 'asset:贴图/方块动画/minecraft/block/fire_0';
import flame from 'asset:贴图/方块动画/minecraft/block/fire_1';
import { Stage, Sky } from './星幕.tsx';
import { anchor, domainView, type Realm } from './地形.ts';

type Frame = { realm: Realm; sec: number };

const endSky = /* glsl */ `
void main() {
  vec3 d = normalize(direction);
  float haze = exp(-abs(d.y + .035) * 5.);
  vec3 voidColor = vec3(.015,.003,.033) + .24 * cosmos(d);
  gl_FragColor = vec4(voidColor + haze * vec3(.11,.028,.156), 1.);
}`;

const daySky = /* glsl */ `
uniform float clearSky, heaven;
void main() {
  vec3 d = normalize(direction);
  vec3 sun = normalize(mix(vec3(-.68,.34,.66),vec3(.44,.31,-.85),heaven));
  float above = smoothstep(-.08,.8,d.y);
  vec3 horizon = mix(vec3(.95,.84,.66),vec3(.55,.74,.94),heaven);
  vec3 zenith = mix(vec3(.065,.31,.82),vec3(.053,.52,.81),heaven);
  vec3 day = mix(horizon, zenith, sqrt(above));
  day=mix(day,vec3(.017,.18,.49),smoothstep(.03,.88,-d.y)*heaven);
  float wisp = dust(3.2 * d.xz / (.32 + abs(d.y)) + vec2(time * .018,0.));
  vec3 overcast = mix(vec3(.115,.033,.092),vec3(.033,.02,.066),above);
  overcast += vec3(.24,.038,.045) * smoothstep(.39,.81,wisp);
  day += vec3(.21,.18,.13) * smoothstep(.43,.78,wisp);
  vec3 c = mix(overcast,day,clearSky);
  float facing = max(dot(d,sun),0.);
  vec3 right = normalize(cross(sun,vec3(0.,1.,0.)));
  vec3 up = cross(right,sun);
  float edge = max(abs(dot(d,right)),abs(dot(d,up)));
  float disc = step(.9,facing) * (1. - smoothstep(.047,.047 + max(.001, fwidth(edge)),edge));
  float veil=exp(-max(edge-.046,0.)*21.)*step(.89,facing);
  c += clearSky * vec3(1.,.73,.31) * (pow(facing,23.) * .28 + veil * .42 + disc * 5.2);
  gl_FragColor = vec4(c,1.);
}`;

const cloudExtent = { west: -576, east: 576, south: -576, north: 576 };
const fullCloud = () => 1;
const cloudTop: RGB = [.72, .84, .99];
const cloudBottom: RGB = [.96, .99, 1];

// 方块云只建底面和侧壁。天堂从高处看，把底面翻到上面，留出岛间的云隙。
function Clouds({ high, sec, daylight }: { high: boolean; sec: number; daylight: number }) {
  const materials = useMemo(() => makeCloudMaterials((m) => {
    if (m instanceof T.MeshBasicMaterial) m.fog = true;
    return m;
  }), []);
  useEffect(() => () => {
    materials.depthMaterial.dispose();
    materials.颜色.dispose();
  }, [materials]);
  materials.颜色.color.setScalar(high ? .37 : lerp(.095, .90, daylight));
  return <group rotation={[high ? Math.PI / 2 : -Math.PI / 2, 0, 0]} position={[-sec * .64, high ? -69 : 232, 0]}>
    {/* 原版云图取北侧岛隙有云、主世界日轮前留空的两块。 */}
    <VanillaBlockCloud offset={high ? [348, 276] : [84, 1116]} extent={cloudExtent}
      remain={fullCloud} drift={0} 色={high ? cloudTop : cloudBottom} bottomHeight={0} materials={materials} />
  </group>;
}

const fires: AnimatedBlockTexture[] = [
  { name: 'minecraft:block/fire_0', strip: fire, frames: Array.from({ length: 32 }, (_, i) => (16 + i) % 32) },
  { name: 'minecraft:block/fire_1', strip: flame },
];

function Lava({sec}:{sec:number}) {
  useBlockTextureAnimation(fires,sec);
  return null;
}

type Atmosphere = { sky: string; ground: string; fill: number; key: string; direct: number; dir: V3; fog: string; near: number };
const light: Record<Realm, Atmosphere> = {
  nether: { sky: '#ffc3a5', ground: '#ff5f28', fill: 1.55, key: '#ff9a5a', direct: 2.8, dir: [-6, 5, -3], fog: '#762416', near: 37 },
  end: { sky: '#cab3ff', ground: '#a56ad4', fill: .85, key: '#ffeab9', direct: 1.27, dir: [4, 5, 7], fog: '#602574', near: 58 },
  sky: { sky: '#d1f2ff', ground: '#88b9cb', fill: 1.53, key: '#ffe4a9', direct: 3.6, dir: [.44, .31, -.85], fog: '#6c9fc7', near: 92 },
  earth: { sky: '#bfb5f6', ground: '#694457', fill: 1.05, key: '#ffa790', direct: 1.9, dir: [-.68, .34, .66], fog: '#683c65', near: 68 },
};

function Landscape({ realm, sec, children }: Frame & { children: ReactNode }) {
  const camera = useThree((s) => s.camera) as T.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const view = domainView(realm, sec);
  // VoxelWorld 在 React 渲染时就挑区段。等 useFrame 才摆相机会拿上一帧的视锥。
  const center = view.place(camera, size.width / size.height);
  const stage = anchor(realm);
  const [x, y] = gameToScene(stage);
  const earth = realm === 'earth', heaven = realm === 'sky', nether = realm === 'nether';
  const day = earth ? smoothstep(3.56, 4.77, sec) : 0;
  const tone = light[realm];
  const tint = (dusk: string, dawn: string) => new T.Color(dusk).lerp(new T.Color(dawn), day);
  const fog = tint(tone.fog, '#ffdfae');
  useBlockGlow(nether ? 1.72 : .73);
  useSelfLight(nether ? .034 : .081);
  useHeightFog(heaven ? { start: stage[1] - 111, halfLife: 36, density: .0014 } : { start: 0, halfLife: 1, density: 0 });

  return <>
    <fog attach="fog" args={[fog, Math.max(tone.near,(view.farM-210)*.73), view.farM * .98]} />
    {nether ? <color attach="background" args={[fog]} /> : realm === 'end' ? <Sky sec={sec} fragment={endSky} />
      : <Sky sec={sec} fragment={daySky} params={{ clearSky: heaven ? 1 : day, heaven: heaven ? 1 : 0 }} />}
    <hemisphereLight args={[tint(tone.sky, '#c2e4ff'), tint(tone.ground, '#8f9467'), tone.fill + .58 * day]} />
    <directionalLight color={tint(tone.key, '#ffedbe')} intensity={tone.direct + day * 4.85} position={tone.dir} />
    <directionalLight color={nether ? '#a3c2ff' : '#dbebff'} position={[3, 2, -4]} intensity={nether ? .66 : .56} />
    {nether && <Lava sec={sec}/>}
    <BreakableWorld realm={realm} sec={sec} view={view} center={center}
      clearPlants={earth || heaven ? [[x-5.5,y-5.5,x+5.5,y+5.5]] : undefined}/>
    <group position={stage}>
      {(heaven || earth) && <Clouds high={heaven} sec={sec} daylight={day} />}
      {children}
    </group>
  </>;
}

export function Domain({ realm, sec, children }: Frame & { children: ReactNode }) {
  const hot=smoothstep(1.17,1.45,sec)*(1-smoothstep(1.92,2.37,sec));
  const exposure=(realm==='sky'?.81:.98)*(1-hot*(realm==='earth'?.53:.4));
  return <Stage strength={(realm === 'sky' ? .22 : .29)*(1-hot*.62)} exposure={exposure}>
    <Landscape realm={realm} sec={sec}>{children}</Landscape>
  </Stage>;
}
