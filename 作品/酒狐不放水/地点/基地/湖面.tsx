// 基地的水：湖面照镜面倒影（每帧先从水面下的镜像机位把场景画一遍）+ 波纹 + 按深浅透出湖底，溪水用天光反射，瀑布是往下流的白纹。
// 倒影在 useFrame(−1) 里画，早于 屏幕AO.tsx 的离屏几遍（1）；镜像机位的近裁剪面贴着水面（three 的 Reflector 那套斜裁剪），水下的东西不会照进来。
import { useFrame } from '@react-three/fiber';
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { BaseMeshes, WaterCell, WaterFall } from './网格.ts';

/** 水面比格顶低一线，同原版水 */
const drop = 1 / 9;
const uniforms = { mirror: { value: null as THREE.Texture | null }, mirrorMatrix: { value: new THREE.Matrix4() }, mirrorOn: { value: 0 }, waterTime: { value: 0 }, waterGain: { value: 1 } };

/** 每格起多少白沫：跌水的水舌、落点最白，再往下游一格还剩一半 */
const foamAround = (falls: readonly WaterFall[]) => {
  const foam = new Map<string, number>();
  for (const f of falls) {
    const [dx, dz] = ([[1, 0], [-1, 0], [0, -1], [0, 1]] as const)[f.dir];
    [0.7, 1, 0.5].forEach((v, i) => {
      const key = `${f.x + dx * i},${f.z + dz * i}`;
      foam.set(key, Math.max(foam.get(key) ?? 0, v));
    });
  }
  return foam;
};
const flat = (cells: readonly WaterCell[], falls: readonly WaterFall[] = []) => {
  const pos = new Float32Array(cells.length * 12), depth = new Float32Array(cells.length * 4), foam = new Float32Array(cells.length * 4), index = new Uint32Array(cells.length * 6);
  const deep = new Map(cells.map((c) => [`${c.x},${c.z}`, c.depth])), white = foamAround(falls);
  cells.forEach((c, i) => {
    const h = c.top + 1 - drop, y0 = -c.z - 1;
    pos.set([c.x, y0, h, c.x + 1, y0, h, c.x + 1, y0 + 1, h, c.x, y0 + 1, h], i * 12);
    // 四角的水深取相邻四格平均，岸边过渡才不起格子
    [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([dx, dz], k) => {
      const near = [[0, 0], [dx!, 0], [0, dz!], [dx!, dz!]].map(([a, b]) => deep.get(`${c.x + a!},${c.z + b!}`) ?? 0);
      depth[i * 4 + k] = near.reduce((s, v) => s + v, 0) / 4;
      foam[i * 4 + k] = [[0, 0], [dx!, 0], [0, dz!], [dx!, dz!]].reduce((s, [a, b]) => s + (white.get(`${c.x + a!},${c.z + b!}`) ?? 0), 0) / 4;
    });
    index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: cells.length * 12 }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
  g.setAttribute('foam', new THREE.BufferAttribute(foam, 1));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
};
const curtain = (falls: readonly WaterFall[]) => {
  const pos: number[] = [], index: number[] = [];
  for (const f of falls) {
    const s = -f.z - 1, o = 0.06;
    // 东、西、北、南四个方向各一面
    const edge = [[f.x + 1 + o, s, f.x + 1 + o, s + 1], [f.x - o, s + 1, f.x - o, s], [f.x + 1, s + 1 + o, f.x, s + 1 + o], [f.x, s - o, f.x + 1, s - o]][f.dir]!, n = pos.length / 3;
    pos.push(edge[0]!, edge[1]!, f.y0, edge[2]!, edge[3]!, f.y0, edge[2]!, edge[3]!, f.y1, edge[0]!, edge[1]!, f.y1);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
};

const noiseGlsl = /* glsl */ `
float wHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float wNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( wHash( i ), wHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( wHash( i + vec2( 0.0, 1.0 ) ), wHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
vec2 wSlope( vec2 p, float t ) {
  vec2 s = vec2( 0.0 );
  for ( int i = 0; i < 5; i ++ ) {
    float k = 0.35 * pow( 1.9, float( i ) ), a = 2.4 * float( i ) + 0.7;
    vec2 d = vec2( cos( a ), sin( a ) );
    s += d * cos( dot( d, p ) * k + t * sqrt( k ) * 1.6 + 3.0 * wNoise( p * 0.13 + float( i ) * 7.1 ) ) * 0.011;
  }
  return s;
}
`;
/** 白沫顺着水往南漂；亮度用这一点真正照到的光，背阴处跟着暗 */
const foamGlsl = /* glsl */ `
  vec2 drift = vAt.xz - vec2( 0.0, waterTime * 1.5 );
  float churn = wNoise( drift * vec2( 5.0, 2.2 ) ) * 0.6 + wNoise( drift * vec2( 12.0, 6.0 ) ) * 0.4;
  float froth = smoothstep( 0.0, 0.25, vFoam ) * smoothstep( 0.72 - 0.72 * vFoam, 1.0 - 0.5 * vFoam, churn );
  vec3 lit = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) / max( diffuseColor.rgb, vec3( 1e-3 ) );
  outgoingLight = mix( outgoingLight, lit * vec3( 0.72, 0.84, 0.88 ), froth );
  diffuseColor.a = mix( diffuseColor.a, 0.94, froth );`;
const waterMaterial = (mirrored: boolean) => {
  const m = new THREE.MeshStandardMaterial({ color: '#0b2f38', roughness: 0.12, metalness: 0, transparent: true, depthWrite: false });
  // 湖和溪的改法源码一样，不分开标的话 three 会拿同一个着色器程序给两边用
  m.customProgramCacheKey = () => `基地的水-${mirrored}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader =
      `attribute float depth;\n${mirrored ? '' : 'attribute float foam;\nvarying float vFoam;\n'}uniform mat4 mirrorMatrix;\nvarying vec4 vMirror;\nvarying vec3 vAt;\nvarying float vDeep;\n` +
      s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vec4 at = modelMatrix * vec4( transformed, 1.0 );\n  vAt = at.xyz; vMirror = mirrorMatrix * at; vDeep = depth;' + (mirrored ? '' : ' vFoam = foam;'));
    s.fragmentShader =
      `uniform sampler2D mirror;\nuniform float mirrorOn;\nuniform float waterTime;\nvarying vec4 vMirror;\nvarying vec3 vAt;\nvarying float vDeep;\n${mirrored ? '' : 'varying float vFoam;\n'}${noiseGlsl}` +
      s.fragmentShader
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  vec2 slope = wSlope( vAt.xz, waterTime );\n  normal = normalize( ( viewMatrix * vec4( normalize( vec3( - slope.x, 1.0, - slope.y ) ), 0.0 ) ).xyz );')
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
  vec3 toEye = normalize( cameraPosition - vAt );
  float facing = clamp( dot( toEye, normalize( vec3( - slope.x, 1.0, - slope.y ) ) ), 0.0, 1.0 );
  float fresnel = 0.02 + 0.98 * pow( 1.0 - facing, 5.0 );
  ${mirrored ? 'vec2 muv = vMirror.xy / vMirror.w + slope * 0.55;\n  vec3 reflected = mix( outgoingLight, texture2D( mirror, muv ).rgb, mirrorOn );' : 'vec3 reflected = vec3( 0.36, 0.47, 0.56 );'}
  // 水体：越深越不透，斜着看走得更远；岸边一线浅水几乎全透
  float path = vDeep / max( 0.18, facing );
  float body = 1.0 - exp( - path * 0.34 );
  vec3 deepColor = outgoingLight * 1.6 + vec3( 0.004, 0.026, 0.034 );
  float solid = 1.0 - ( 1.0 - body ) * ( 1.0 - fresnel );
  outgoingLight = ( deepColor * body * ( 1.0 - fresnel ) + reflected * fresnel ) / max( solid, 1e-3 );
  diffuseColor.a = solid;
  ${mirrored ? '' : foamGlsl}
#include <opaque_fragment>`,
        );
  };
  return m;
};
const fallMaterial = () => {
  const m = new THREE.MeshStandardMaterial({ color: '#dfeef2', roughness: 0.6, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec3 vAt;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    s.fragmentShader =
      `uniform float waterTime;\nvarying vec3 vAt;\n${noiseGlsl}` +
      s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  float across = vAt.x + vAt.z, flow = vAt.y * 0.35 + waterTime * 1.7;\n  float streak = wNoise( vec2( across * 5.0, flow ) ) * 0.6 + wNoise( vec2( across * 13.0, flow * 2.1 ) ) * 0.4;\n  diffuseColor.a = 0.35 + 0.6 * smoothstep( 0.3, 0.75, streak );');
  };
  return m;
};

const Y = new THREE.Vector3(0, 1, 0);
export const BaseWater: React.FC<{ meshes: BaseMeshes; sec: number; mirror: boolean; scale?: number }> = ({ meshes, sec, mirror, scale = 0.75 }) => {
  const parts = useMemo(() => {
    const lake = new THREE.Mesh(flat(meshes.waterCells.filter((c) => c.lake)), waterMaterial(true));
    const stream = new THREE.Mesh(flat(meshes.waterCells.filter((c) => !c.lake), meshes.falls), waterMaterial(false));
    const falls = new THREE.Mesh(curtain(meshes.falls), fallMaterial());
    // 网格外接着铺出去的湖面，远处一直到天边
    const [x0, x1, z1, far] = [-96, 96, 100, 1400];
    const plane = (ax: number, ay: number, bx: number, by: number) => {
      const g = new THREE.PlaneGeometry(bx - ax, by - ay).translate((ax + bx) / 2, (ay + by) / 2, 1 - drop);
      g.setAttribute('depth', new THREE.Float32BufferAttribute([9, 9, 9, 9], 1));
      return new THREE.Mesh(g, lake.material);
    };
    const outer = [plane(-far, -z1 - far, far, -z1), plane(-far, -z1, x0, -8), plane(x1, -z1, far, -8)];
    [lake, stream, falls, ...outer].forEach((m) => {
      m.renderOrder = 6;
      m.name = '基地的水';
      m.receiveShadow = m === falls;
    });
    return [lake, stream, falls, ...outer];
  }, [meshes]);
  useEffect(() => () => parts.forEach((m) => m.geometry.dispose()), [parts]);
  const rt = useMemo(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), []);
  useEffect(() => () => rt.dispose(), [rt]);
  const cam = useMemo(() => new THREE.PerspectiveCamera(), []);
  uniforms.waterTime.value = sec;
  uniforms.mirrorOn.value = mirror ? 1 : 0;
  useFrame(({ gl, scene, camera }) => {
    if (!mirror) return;
    const eye = camera as THREE.PerspectiveCamera;
    eye.updateMatrixWorld();
    const size = gl.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(scale).round();
    if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
    const h = 1 - drop, p = new THREE.Vector3().setFromMatrixPosition(eye.matrixWorld), q = new THREE.Matrix4().extractRotation(eye.matrixWorld);
    const flip = (v: THREE.Vector3) => v.set(v.x, 2 * h - v.y, v.z), ahead = new THREE.Vector3(0, 0, -1).applyMatrix4(q).add(p);
    cam.up.set(0, 1, 0).applyMatrix4(q).reflect(Y);
    cam.position.copy(flip(p.clone()));
    cam.lookAt(flip(ahead));
    cam.near = eye.near;
    cam.far = eye.far;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(eye.projectionMatrix);
    uniforms.mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // 斜裁剪面：水面以下的不照进来
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(Y, new THREE.Vector3(0, h, 0)).applyMatrix4(cam.matrixWorldInverse), P = cam.projectionMatrix.elements;
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    clip.multiplyScalar(2 / clip.dot(new THREE.Vector4((Math.sign(clip.x) + P[8]!) / P[0]!, (Math.sign(clip.y) + P[9]!) / P[5]!, -1, (1 + P[10]!) / P[14]!)));
    P[2] = clip.x;
    P[6] = clip.y;
    P[10] = clip.z + 1 - 0.003;
    P[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const before = gl.getRenderTarget();
    parts.forEach((m) => (m.visible = false));
    gl.setRenderTarget(rt);
    gl.clear();
    gl.render(scene, cam);
    gl.setRenderTarget(before);
    parts.forEach((m) => (m.visible = true));
    uniforms.mirror.value = rt.texture;
  }, -1);
  return (
    <>
      {parts.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
};
