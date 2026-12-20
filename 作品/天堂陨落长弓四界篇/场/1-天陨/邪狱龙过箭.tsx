// 邪狱龙停在末地外岛上方。SRP 1.10.9 的模型、普通皮肤和飞行分支取自用户 12-12 提供的原件。
// 12-13 用户指定「最后落下的时候应该要穿过一个邪狱龙」。沿用外岛局部秒，箭尖和落地都听地形时钟。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import type {} from '@react-three/fiber';
import { builtins } from '@engine/anim/姿态程序.ts';
import { ownPartGeometry, type EntityModelData, type EntityPart, type PartPose } from '@engine/model/实体模型.tsx';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { png } from '@engine/model/贴图.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { hitSparksGlows, type HitSpark } from '@库/特效/命中火花状态.ts';
import source from 'asset:模型/天陨/邪狱龙';
import skin from 'asset:贴图/天陨/邪狱龙';
import { anchor, islandArrowHeight } from './地形.ts';

// ModelHeblu.func_78087_a 中双翼、头部完好的普通飞行。翼拍按 ModelSRP.swingZ，其余按游戏单精度查表。
const f = Math.fround;
const cosine = builtins['net/minecraft/util/Mth.cos(F)F'];
const sine = builtins['net/minecraft/util/Mth.sin(F)F'];
const tails = ['jointT1', 'jointT_1', 'jointT_3', 'jointT_5', 'jointT_7', 'jointT_9', 'jointT_11'];

// 八束卷须的活动节。每项按节号、静态偏航、带方向的波形编号、侧倾排列。
const tendrils: Record<string, [number, number, number, number?][]> = {
  A: [[1,.2,-1,-.8],[3,-.4,-2],[5,.7,4],[6,.5,1]],
  B: [[1,-.4,-3,.8],[3,.4,4],[5,.7,-2],[7,.5,1],[8,.5,-4]],
  C: [[1,.7,1],[3,-.7,-2],[5,-.7,1],[7,-.5,-3],[8,-.5,-4]],
  D: [[1,.8,2,.7],[3,.4,-4],[5,.5,1],[7,-.5,3],[9,-.5,1],[10,-.5,-3],[11,-.5,-4]],
  E: [[1,.2,3,.8],[3,.4,2],[5,.7,4],[6,.5,-3]],
  F: [[1,.7,-1,-.5],[3,.7,-3],[5,.7,-4],[7,-.5,2],[9,-.5,-2],[10,-.5,-4],[11,-.5,3]],
  G: [[1,.7,-4],[3,-.7,-3],[5,-.7,-1],[7,-.5,4],[8,-.5,2]],
  H: [[1,-.4,-4,-.8],[3,.4,3],[5,.7,-3],[7,.5,-2],[8,.5,-1]],
};

function dragonPose(sec: number, phase = 0): Record<string, PartPose> {
  const age = f(20*sec + phase);
  const table = (speed: number, amplitude: number, shift = 0, wave = cosine) =>
    f(wave(f(f(age*f(speed)) + f(shift))) * f(amplitude));
  const swing = (speed: number, shift: number, amplitude: number, base: number) =>
    f(f(.75*f(amplitude)) * Math.cos(f(f(age*f(speed)) + f(shift))) + f(.75*f(base)));
  const pose: Record<string, PartPose> = {};
  const rotate = (name: string, x: number, y = 0, z = 0) => {
    pose[name] = { rot: [f(x),f(y),f(z)] };
  };

  // 原版 offsetY 先于部件自身变换，以格为单位。合入根轴心时还原到像素，保留原 pivot。
  pose.mainbody = { offset: [0,-29 + 16*table(.2,.72),-22], rot: [f(-.8),0,0] };
  const inside = swing(.32,-2,2,.8);
  const outside = swing(.32,2.5,1.9,-1);
  for (const side of ['L','R']) {
    const sign = side === 'L' ? 1 : -1;
    rotate('joint'+side+'W1',.5,sign*.5);
    rotate('joint'+side+'W1_1',0,0,sign*inside);
    rotate('joint'+side+'W2',0,0,sign*outside);
  }

  const pitch = table(.0751,.0512106), yaw = table(.0872,.06107411), roll = table(.09669,.0515075);
  for (let i=1; i<=5; i++) rotate('jointN'+i,f(i<=2 ? .4 : .3)+pitch,yaw,roll);
  const tail = table(.14,.4);
  for (const name of tails) rotate(name,0,tail);

  rotate('jointFFLL',.5);
  rotate('jointFFRL',.51);
  for (const name of ['jointFFLL_1','jointFFRL_1','jointFL']) rotate(name,0);
  rotate('jointFLL',f(.5)+table(.181,.11,2.7),0,table(.112,.05,5.1,sine));
  rotate('jointFRL',f(.555)+table(.116,.11,4.4),0,-table(.088,.05,4,sine));
  rotate('jointBLL',f(.6)+table(.123,.13,1.4),0,table(.083,.06,3.6,sine));
  rotate('jointBRL',f(.65)+table(.169,.13,3.2),0,-table(.097,.06,.7,sine));
  rotate('jointBBLL',f(.8)+table(.137,.16,.3),0,table(.091,.07,1.1,sine));
  rotate('jointBBRL',f(.75)+table(.151,.16,2.1),0,-table(.104,.07,2.8,sine));
  rotate('jointFLL_1',f(.1)+table(.149,.07,4.6));
  rotate('jointBLL_1',f(.12)+table(.133,.08,2.4));
  rotate('jointBRL_1',f(.12)+table(.163,.08,.6));
  rotate('jointBBLL_1',f(.15)+table(.157,.09,1.9));
  rotate('jointBBRL_1',f(.15)+table(.142,.09,3.8));

  const waves = [0,table(.123,.25),table(.233,.21),table(.1435,.29),table(.2,.24)];
  for (const [bundle, joints] of Object.entries(tendrils)) {
    for (const [id, base, wave, twist] of joints) {
      rotate('hjoint'+bundle+'_'+id,0,f(base)+Math.sign(wave)*waves[Math.abs(wave)],twist);
    }
  }
  // 口缘若干轴在同一帧连续覆盖。取分支退出前真正生效的值，不把中间结果相加。
  rotate('jointMD',waves[4],-waves[1]);
  rotate('jointMU',waves[1],waves[4]);
  rotate('jointLM',-waves[4]);
  rotate('jointRM',-waves[1]);
  rotate('jointDM',-waves[1],waves[2]);
  rotate('jointUM',-waves[4],waves[2]);
  return pose;
}

const crossingSec = 1.05;
const crossingHeight = islandArrowHeight(crossingSec);
// 以游戏刻选翼拍相位，避免近翼盖住进入点。相机不随龙转动。
const strikeTicks = 121.31;
const model = (source as unknown as { models: Record<string, EntityModelData> }).models['邪狱龙'];
const texture = entityTexture(png(skin)).clone();
texture.generateMipmaps = true;
texture.minFilter = T.NearestMipmapLinearFilter;
texture.needsUpdate = true;

// 穿过这一瞬间，龙的位移和翼拍在箭的时间尺度上均不可见。冻结原模型飞行周期中的同一帧。
// 屏幕中龙身的位移完全来自实景机位和透视，命中时仅更新表面受光与接触火星。
const stance=dragonPose(0,strikeTicks);
const position=new T.Vector3(0,crossingHeight,0);
const rotation=new T.Euler(.65,-2.78,-.14,'YXZ');

type Link = { part:EntityPart; parent:number; geo:T.BufferGeometry };
const rig: Link[] = [];
function collect(part: EntityPart, parent: number) {
  const index = rig.length;
  rig.push({part,parent,geo:ownPartGeometry(part,model.texSize)});
  for (const child of part.children) collect(child,index);
}
collect(model.root,-1);

function bones(pose: Record<string,PartPose>, pool: T.Matrix4[]) {
  const euler = new T.Euler();
  for (const [i,{part,parent}] of rig.entries()) {
    const turn = pose[part.name];
    const [x,y,z] = turn?.rot ?? part.pose.rot;
    const [a,b,c] = turn?.offset ?? part.pose.offset;
    const matrix = pool[i].makeRotationFromEuler(euler.set(x,y,z,'ZYX')).setPosition(a,b,c);
    if (parent >= 0) matrix.premultiply(pool[parent]);
  }
}

// 取原模型胸甲 body_2 内部的固定点。将原始姿势的胸甲中心固定在箭的世界轴线上。
const rest = new T.Matrix4().makeScale(1/16,-1/16,-1/16);
const chest = rig.findIndex(link=>link.part.name==='body_2');
function centerAtContact() {
  const pose = rig.map(()=>new T.Matrix4());
  bones(stance,pose);
  return new T.Vector3(0,10,6).applyMatrix4(pose[chest]).applyMatrix4(rest).negate();
}
rest.setPosition(centerAtContact());

// 模型各部件合并为一次绘制，UV、原图透明区和镜像面序都交给实体模型正本。
function makeDragon() {
  const pool = rig.map(()=>new T.Matrix4());
  const uv:number[] = [], index:number[] = [];
  for (const {geo} of rig) {
    const offset = uv.length/2;
    for (const k of geo.index!.array) index.push(offset+k);
    uv.push(...geo.attributes.uv.array);
  }
  const xyz = new T.BufferAttribute(new Float32Array(uv.length*3/2),3);
  const normal = new T.BufferAttribute(new Float32Array(xyz.array.length),3);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',xyz);
  geometry.setAttribute('normal',normal);
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  // 普通本体只有 heblu.png。heblumc.png 属于分身。沿用末地半球光和两束平行光，箭尖只在近处照亮龙身。
  const material = new T.MeshStandardMaterial({
    map:texture, side:T.DoubleSide, roughness:.79, alphaTest:.1,
    emissiveMap:texture, emissive:0xffffff, emissiveIntensity:.17,
  });
  const [x,y,z] = anchor('end');
  const tip = {value:new T.Vector3(x,y,z)};
  material.onBeforeCompile = shader => {
    shader.uniforms.dragonTip = tip;
    shader.fragmentShader = 'uniform vec3 dragonTip;\n' + shader.fragmentShader
      .replace('#include <opaque_fragment>', `vec3 ray = (viewMatrix * vec4(dragonTip,1.)).xyz + vViewPosition;
        float distanceSq = dot(ray,ray);
        float facing = max(0.,dot(normal,ray*inversesqrt(.001+distanceSq)));
        outgoingLight += vec3(.28,.91,1.65)*(.26+facing)*(.3+diffuseColor.rgb)/(1.+.17*distanceSq);
        #include <opaque_fragment>`);
  };
  const vertex = new T.Vector3();
  const joint = new T.Matrix4();
  function update(t:number) {
    tip.value.y = y+islandArrowHeight(crossingSec+t);
  }
  {
    bones(stance,pool);
    let cursor = 0;
    for (const [i,{geo}] of rig.entries()) {
      joint.multiplyMatrices(rest,pool[i]);
      const {position:pos,normal:norm} = geo.attributes;
      for (let k=0; k<pos.count; k++,cursor++) {
        vertex.fromBufferAttribute(pos,k).applyMatrix4(joint);
        xyz.setXYZ(cursor,vertex.x,vertex.y,vertex.z);
        vertex.fromBufferAttribute(norm,k).transformDirection(joint);
        normal.setXYZ(cursor,vertex.x,vertex.y,vertex.z);
      }
    }
    xyz.needsUpdate = normal.needsUpdate = true;
  }
  return {geometry,material,update};
}

// 来自逐三角形、逐贴图透明度的交点。两束残光只在箭尖到各自表面以后出现。
const enterAt = -0.00433776, emergeAt = 0.00838718;
const contact: HitSpark[] = [
  {at:[0,islandArrowHeight(crossingSec+enterAt),0],sec:enterAt,dir:[0,1,0],
    color:[.28,1.18,1.87],size:3.86,count:30,durationSec:.09,focus:.28,seed:831},
  {at:[0,islandArrowHeight(crossingSec+emergeAt),0],sec:emergeAt,dir:[0,-1,0],
    color:[1.64,.86,.26],size:3.46,count:34,durationSec:.105,focus:.62,seed:833},
];

function Draconite({t}:{t:number}) {
  const batch = useMemo(makeDragon,[]);
  useEffect(()=>()=>{batch.geometry.dispose();batch.material.dispose();},[batch]);
  batch.update(t);
  const sparks = hitSparksGlows(contact,t);
  return <>
    <mesh geometry={batch.geometry} material={batch.material} position={position} rotation={rotation} frustumCulled={false}/>
    {sparks.length>0 && <GlowQuads items={sparks} nearFade={[.32,1.15]}/>}
  </>;
}

export function CrossingDragon({sec}:{sec:number}){
  return sec>=-.68 && sec<1.4 ? <Draconite t={sec-crossingSec}/> : null;
}
