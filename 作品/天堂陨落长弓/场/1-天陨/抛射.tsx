// 以地壳实际切除区的格顶为发射点。近处一格一格剥开，远处成片的断层共用质心、速度和转轴。
// 从起飞到下坠的位移及转动在顶点着色器按秒算，单帧只更新时钟。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { clamp01, mulberry32, pick, smoothstep, type Rng } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { png } from '@engine/model/贴图.ts';
import { blockAtlas, blockAtlasGlsl, buildMips } from '@engine/voxel/真实方块图集.ts';
import { textureNames } from '@engine/voxel/真实方块表.ts';
import malignant from 'asset:贴图/天陨/malignant_flesh';
import fibrous from 'asset:贴图/天陨/fibrous_flesh';
import { surface, type Realm } from './地形.ts';
import { ejectaSites, scars, waveDelay, waveRadius } from './地壳.ts';

type Scar = ReturnType<typeof scars>[number];
type Skin = readonly [side: number, top: number, bottom: number];

const tile = (name: string) => {
  const index = textureNames.indexOf('minecraft:block/' + name);
  if (index < 0) throw new Error('地层碎块找不到方块贴图 ' + name);
  return index;
};
const stone = (name: string, top = name): Skin => [tile(name), tile(top), tile(top)];
const grass: Skin = [tile('grass_block_side'), tile('grass_block_top'), tile('dirt')];
const infected: Skin[] = [[-1,-1,-1],[-2,-2,-2],stone('nether_wart_block'),stone('blackstone','blackstone_top')];
const endStone = stone('end_stone'), rock = stone('stone'), soil = stone('dirt');
const netherrack = stone('netherrack'), blackstone = stone('blackstone','blackstone_top');
const layers: Record<Realm, { cap: Skin[]; deep: Skin[]; seed: number }> = {
  nether: { cap: [netherrack,netherrack,netherrack,netherrack,blackstone],
    deep: [stone('basalt_side','basalt_top'),blackstone,netherrack,netherrack,netherrack,netherrack], seed: 856 },
  end: { cap: [endStone], deep: [endStone], seed: 2461 },
  sky: { cap: [grass,grass,soil], deep: [rock,rock,rock,rock,stone('diorite'),soil], seed: 5513 },
  earth: { cap: [grass,soil,soil,rock], deep: [rock,rock,rock,rock,stone('andesite'),rock,soil,stone('coal_ore')], seed: 379 },
};

function launchTime(realm: Realm, hole: Scar, [x,,z]: V3) {
  return hole.at + waveDelay(realm, hole, Math.hypot(x-hole.x,z-hole.z));
}

type Motion = {
  center: V3; start: number; velocity: V3; drag: number;
  axis: V3; spin: number; span: number; life: number;
};

function fragments(realm: Realm) {
  const field = scars(realm);
  const { cap, deep, seed } = layers[realm];
  const end = realm === 'end', sky = realm === 'sky', nether = realm === 'nether';
  const buffers = { eFrom: [] as number[], eSpeed: [] as number[], eSpin: [] as number[],
    eOffset: [] as number[], eBox: [] as number[], eFace: [] as number[] };
  const box = (motion: Motion, offset: V3, size: V3, tex: Skin, shade: number) => {
    buffers.eFrom.push(...motion.center, motion.start);
    buffers.eSpeed.push(...motion.velocity, motion.drag);
    buffers.eSpin.push(...motion.axis, motion.spin);
    buffers.eOffset.push(...offset, motion.life);
    buffers.eBox.push(...size, motion.span);
    buffers.eFace.push(...tex, shade);
  };

  // 同一地块取较早到达的波，已经挖空的位置不再抛射。
  const used = new Set<number>();
  const place = (point: V3, source: Scar, rand: Rng) => {
    const [x,y,z] = point, key = (x+4096)*8192 + z;
    if (used.has(key)) return;
    used.add(key);
    let scar = source, start = launchTime(realm, scar, point);
    for (const other of field) {
      if (other === source || other.at >= start || Math.hypot(x-other.x,z-other.z) > other.r*.92) continue;
      const arrival = launchTime(realm, other, point);
      if (arrival < start) { scar = other; start = arrival; }
    }
    const dx = x-scar.x, dz = z-scar.z, radius = Math.hypot(dx,dz);
    const distance = Math.hypot(x,z);
    if (distance < 3.8 || radius < .25) return;
    const near = distance < 11;
    const nx = dx/radius, nz = dz/radius;
    const angle = Math.atan2(dz,dx);
    const ridge = Math.sin(angle*11 + radius*.025) * .54 + Math.cos(angle*4 - radius*.038) * .46;
    const wide = smoothstep(10, end ? 115 : 67, distance);
    const rim = clamp01(radius/scar.r);
    const contaminated = rand() < (near ? .54 : end ? .045 : .16);
    const capType = () => pick(rand, contaminated ? infected : cap);
    const deepType = () => pick(rand, contaminated && rand() < .27 ? infected : deep);
    const fragmentsHere = near ? 1 : 2 + Math.floor(rand()*2);
    const falling = !near && (end || sky) && rand() < (ridge < -.18 ? .64 : .27);

    const launch = (span: number, kind: 'slab'|'block'|'chip', down: boolean): Motion => {
      const slab = kind === 'slab', chip = kind === 'chip';
      const scatter = (rand()-.5)*(chip ? 1.18 : .68) + ridge*.24;
      const spread = (.68 + rand()*.69) * (1.14 - .46*rim);
      const push = (down ? .39 : 1) * spread * (near ? 8 : 14 + wide*(end ? 62 : 23));
      const lift = down ? -(5 + rand()*(end ? 45 : 19)) :
        (near ? 7 : nether ? 11 : end ? 18+wide*54 : 17+wide*14) * (.5+rand()*.71) * (chip?1.26:1);
      const ax = nz + rand()*.42 - .21, ay = (rand()-.5)*.82, az = -nx + rand()*.42 - .21;
      const len = Math.hypot(ax,ay,az);
      const life = near ? .54+rand()*.52 : end ? 2.19+rand()*1.2 : .97 + rand()*.92 + (slab ? .42 : 0);
      const offset = slab ? 0 : .74;
      return {
        center: [x + (rand()-.5)*offset, y - (slab ? .55 : span*.21), z + (rand()-.5)*offset],
        start: start + (chip ? rand()*.086 : slab ? 0 : rand()*.034),
        velocity: [(nx - nz*scatter)*push, lift, (nz + nx*scatter)*push],
        drag: slab ? .13+rand()*.26 : chip ? 1.11+rand()*.52 : .37+rand()*.47,
        axis: [ax/len, ay/len, az/len],
        spin: (rand()>.26 ? 1 : -1) * (slab ? .54 + rand()*1.4 : chip ? 10+rand()*14 : 2+rand()*7),
        span, life: realm === 'earth' ? Math.min(life, Math.max(.32,3.98-start)) : life,
      };
    };

    // 大断层横向由有缺口的格柱拼合，下面逐层收窄。各格柱共用一条抛物线，不拆成齐排飞石。
    const slabOdds = (end ? .126 : .076) * (1 + ridge*.68) * smoothstep(9,22,distance);
    if (rand() < slabOdds) {
      const step = 1 + Math.floor(wide * rand() * (end ? 5.7 : 2.25));
      const depth = rand() < .44 ? 2 : 3;
      const span = step * 3.5;
      const motion = launch(span,'slab',falling);
      const skin = capType();
      const shade = .86 + .14*rand();
      for (let i=-1; i<=1; i++) for (let j=0;j<depth;j++) {
        const central = i===0 && j===1;
        if (!central && rand() < (Math.abs(i)===1 && j!==1 ? .46 : .115)) continue;
        const h = step * (central ? 3 : 1+Math.floor(rand()*1.8));
        const ox = i*step, oz = (j-(depth-1)*.5)*step;
        const upper = central || rand()>.36 ? .5 : .5 - Math.ceil(step*.47);
        box(motion,[ox,upper-.5,oz],[step,1,step],skin,shade);
        if (h>1) box(motion,[ox,upper-1-(h-1)*.5,oz],[step,h-1,step],deepType(),shade*.82);
      }
    }
    for (let k=0;k<fragmentsHere;k++) {
      const chip = k>0 || near;
      const width = chip ? (.16+.53*rand())*(1+wide*(end?2.54:.37)) :
        .73 + Math.floor(rand()*wide*(end?3.35:1.35)) + .25*rand();
      const height = width * (chip ? .58+rand()*.54 : .87+rand()*.28);
      const motion = launch(width, chip?'chip':'block', falling && rand()>.28);
      box(motion,[0,0,0],[width,height,width],k===0?capType():deepType(),.79+rand()*.21);
    }
  };
  for (const [i,scar] of field.entries()) {
    const rand = mulberry32(seed + 617*i);
    if (i===0) for (const p of surface(realm)) {
      if (Math.hypot(p[0],p[2]) < scar.r && rand()<.46) place(p,scar,rand);
    }
    for (const point of ejectaSites(realm,scar)) place(point,scar,rand);
  }
  return buffers;
}

const sharedVertex = /* glsl */ `
uniform float sceneSec;
attribute vec4 eFrom;
attribute vec4 eSpeed;
attribute vec4 eSpin;
attribute vec4 eOffset;
attribute vec4 eBox;
attribute vec4 eFace;
varying vec4 eSurface;
vec3 turnRock(vec3 p, vec3 axis, float c, float s) {
  return p*c + cross(axis,p)*s + axis*dot(axis,p)*(1.-c);
}
`;

// 速度按线性阻力衰减，重力 32 格/秒²。只在出射最初几十毫秒贴着断面掀起，此后绕质心翻滚。
const motionVertex = /* glsl */ `
float age = sceneSec - eFrom.w;
if (age < 0. || age >= eOffset.w) {
  gl_Position = vec4(2.,2.,2.,1.);
  return;
}
float drag = eSpeed.w;
float travel = (1.-exp(-drag*age))/drag;
vec3 center = eFrom.xyz + eSpeed.xyz*travel;
center.y -= 32.*(age-travel)/drag;
float depth = -(modelViewMatrix*vec4(center,1.)).z;
float coverage = .5*projectionMatrix[1][1]*eBox.w/max(.001,depth);
float strength = smoothstep(1.,4.,depth-.57*eBox.w) * (1.-smoothstep(.095,.19,coverage));
strength *= smoothstep(0.,.34,eOffset.w-age);
if (strength < .002) {
  gl_Position = vec4(2.,2.,2.,1.);
  return;
}
// 断面受压，向外翻起后再沿原转轴缓转。大断层的所有格柱同步。
float pry = 1.-exp(-age*13.);
float slab = smoothstep(2.7,4.4,eBox.w);
center.y += slab*min(2.8,eBox.w*.23)*pry;
float roll = eSpin.w*(age-.024*(1.-exp(-age*42.))) + sign(eSpin.w)*slab*.24*pry;
float rc = cos(roll), rs = sin(roll);
vec3 objectNormal = turnRock(normal,eSpin.xyz,rc,rs);
vec3 local = (eOffset.xyz + position*eBox.xyz)*strength;
vec3 displaced = center + turnRock(local,eSpin.xyz,rc,rs);
float layer = normal.y>.5 ? eFace.y : (normal.y<-.5?eFace.z:eFace.x);
vec2 scaleUv = abs(normal.y)>.5 ? eBox.xz : (abs(normal.x)>.5 ? eBox.zy : eBox.xy);
float shade = mix(.77,.995,max(0.,objectNormal.y)) - .18*max(0.,-objectNormal.y) + .045*objectNormal.z;
eSurface = vec4(vec2(uv.x,1.-uv.y)*scaleUv,layer,shade*eFace.w);
`;

const sharedPixel = /* glsl */ `
uniform sampler2D debrisAtlas;
uniform sampler2D malignantTissue;
uniform sampler2D fibrousTissue;
uniform float debrisCell;
uniform float grassTop;
varying vec4 eSurface;
`;

const surfacePixel = /* glsl */ `
vec2 raw = eSurface.xy;
vec2 sampleUv = fract(raw);
float index = floor(eSurface.z+.5);
float footprint = max(length(dFdx(raw)),length(dFdy(raw)));
vec3 rockColor;
if (index < -.5) {
  float lod = clamp(log2(max(.001,footprint*16.)),0.,4.);
  rockColor = index < -1.5 ? textureLod(fibrousTissue,sampleUv,lod).rgb : textureLod(malignantTissue,sampleUv,lod).rgb;
  rockColor *= vec3(.77,.32,.34);
} else {
  float lod = clamp(log2(max(.001,footprint*debrisCell)),0.,log2(debrisCell));
  rockColor = textureLod(debrisAtlas, atlasUv(index, sampleUv), lod).rgb;
  if (abs(index-grassTop)<.5) rockColor *= vec3(.29,.62,.12);
}
diffuseColor.rgb *= rockColor * eSurface.w;
`;

// 草皮和岩石直接读世界图集；寄染块也降级采样，免得机位升高后暗红纹理逐帧闪烁。
function tissueMap(uri: string) {
  const image = png(uri);
  const tex = new T.DataTexture(image.px,image.w,image.h,T.RGBAFormat);
  tex.mipmaps = buildMips(image.px,false,image.w).map((data,k) => ({
    data, width: image.w >> k, height: image.h >> k,
  })) as unknown as T.DataTexture['mipmaps'];
  tex.generateMipmaps = false;
  tex.magFilter = T.NearestFilter;
  tex.minFilter = T.NearestMipmapLinearFilter;
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeDebris(realm: Realm) {
  const buffers = fragments(realm);
  const cube = new T.BoxGeometry();
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex(cube.getIndex());
  for (const key of ['position','normal','uv']) geometry.setAttribute(key,cube.getAttribute(key));
  for (const [key,values] of Object.entries(buffers))
    geometry.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(values),4));
  geometry.instanceCount = buffers.eFrom.length/4;
  const clock = {value:0}, atlas = blockAtlas();
  const red = tissueMap(malignant), dark = tissueMap(fibrous);
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{
      sceneSec:clock, debrisAtlas:{value:atlas.original}, debrisCell:{value:atlas.cell},
      grassTop:{value:grass[1]}, malignantTissue:{value:red}, fibrousTissue:{value:dark},
    });
    shader.vertexShader = sharedVertex + shader.vertexShader
      .replace('#include <beginnormal_vertex>',motionVertex)
      .replace('#include <begin_vertex>','vec3 transformed = displaced;');
    shader.fragmentShader = sharedPixel + blockAtlasGlsl() + '\n' + shader.fragmentShader
      .replace('#include <map_fragment>',surfacePixel);
  };
  material.customProgramCacheKey = () => 'heaven-falling-strata';
  const mesh = new T.Mesh(geometry,material);
  mesh.frustumCulled = false;
  return { mesh, clock, dispose: () => {
    geometry.dispose(); cube.dispose(); material.dispose(); red.dispose(); dark.dispose();
  } };
}

export function Ejecta({realm, sec}: {realm:Realm; sec:number}) {
  const fx = useMemo(() => makeDebris(realm),[realm]);
  useEffect(() => () => fx.dispose(), [fx]);
  fx.clock.value = sec;
  fx.mesh.visible = scars(realm).some(scar => waveRadius(realm,scar,sec)>0);
  return <primitive object={fx.mesh}/>;
}
