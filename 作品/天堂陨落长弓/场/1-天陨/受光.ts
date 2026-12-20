// 烟火下的断面接受来自爆心的暖光，背向火核的面仍保持炭黑。只作用于被击中的物件，不抬高全景曝光。
import * as T from 'three';
import { smoothstep } from '@engine/core/数学.ts';
import { anchor, type Realm } from './地形.ts';

const tints: Record<Realm,T.Vector3Tuple> = {
  earth:[1,.33,.074], nether:[1,.227,.036], end:[.63,.28,1], sky:[.19,.69,1],
};

export function reflectedFire(realm:Realm) {
  const center=new T.Vector3(...anchor(realm));
  const tint=new T.Color().fromArray(tints[realm]);
  const uniforms={flareCenter:{value:center.clone()},flareTint:{value:tint},fireLevel:{value:0}};
  function illuminate(age:number) {
    const updraft=smoothstep(-.014,.225,age);
    const envelope=smoothstep(-.024,.097,age)*(1-smoothstep(.23,.653,age));
    uniforms.flareCenter.value.y=center.y+.85+2.18*updraft;
    uniforms.fireLevel.value=envelope*(.84+.16*Math.cos(31*age+.67));
  }
  function apply(shader:Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0]) {
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader='uniform vec3 flareCenter,flareTint; uniform float fireLevel;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        vec3 toFire=(viewMatrix*vec4(flareCenter,1.)).xyz+vViewPosition;
        float directHeat=max(0.,dot(normal,normalize(toFire)));
        float backRim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float reflectance=(.34+.89*backRim*backRim)*smoothstep(.06,.91,directHeat);
        outgoingLight+=flareTint*fireLevel*reflectance/(1.+.016*dot(toFire,toFire));
        #include <opaque_fragment>`);
  }
  return {illuminate,apply};
}
