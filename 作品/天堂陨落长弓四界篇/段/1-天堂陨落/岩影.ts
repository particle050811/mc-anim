// 完整地形的高度场看不到被抛起的岩板。近景从主光方向单独画一次正在运动的岩石深度。
// 只覆盖主破口，投影固定在岛上，避免相机后退时投影网格也跟着滑动。
import * as T from 'three';
import { smoothstep } from '@engine/core/数学.ts';

const side = 2048;
const range = 520;
export function rockShadow(geometry: T.InstancedBufferGeometry, poses: T.DataTexture, motion: string) {
  const eye = new T.OrthographicCamera(-100, 100, 100, -100, 1, range + 1);
  const aim = new T.Vector3(0, -18, 0);
  eye.position.set(.44, .46, -.85).setLength(255).add(aim);
  eye.lookAt(aim);
  eye.updateMatrixWorld();
  const projection = new T.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
  const depth = new T.DepthTexture(side, side, T.UnsignedIntType);
  depth.compareFunction = T.LessEqualCompare;
  depth.minFilter = depth.magFilter = T.LinearFilter;
  const target = new T.WebGLRenderTarget(side, side, { depthTexture: depth });
  const scene = new T.Scene();
  const material = new T.ShaderMaterial({
    uniforms: { poses: { value: poses } },
    vertexShader: motion + /* glsl */ `
      void main(){
        vec3 n=normal;
        float heat;
        vec3 p=islandMotion(n,heat);
        // 交叉草叶、镂空树冠和气云不能投下实心方形的阴影。
        gl_Position=(extent.w>=3.&&extent.w<=5.)?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
    colorWrite: false,
  });
  const rocks = new T.Mesh(geometry, material);
  rocks.frustumCulled = false;
  scene.add(rocks);
  const weight = { value: 0 };
  function update(gl: T.WebGLRenderer, sec: number) {
    weight.value = smoothstep(1.41, 1.51, sec) * (1 - smoothstep(2.04, 2.53, sec));
    // 跳帧直接进入远景时也必须绑定有效的深度比较纹理。空纹理不能供 sampler2DShadow 使用，
    // 即使此时着色器跳过阴影采样，WebGL 也会拒绝整批岩块的绘制。
    if (!weight.value) {
      gl.initRenderTarget(target);
      return;
    }
    const previous = gl.getRenderTarget();
    try {
      gl.setRenderTarget(target);
      gl.clearDepth();
      gl.render(scene, eye);
    } finally {
      gl.setRenderTarget(previous);
    }
  }
  return {
    uniforms: { slabDepth: { value: depth }, sunProjection: { value: projection }, shadowMix: weight },
    update,
    dispose() { target.dispose(); material.dispose(); },
  };
}

export const shadowGLSL = /* glsl */ `
uniform highp sampler2DShadow slabDepth;
uniform mat4 sunProjection;
uniform float shadowMix;
varying vec3 rockPoint;
float sunlight(vec3 n, float lit){
  if(shadowMix<=0. || lit<=0.)return 1.;
  vec3 clip=(sunProjection*vec4(rockPoint+.084*n,1.)).xyz;
  float strength=shadowMix*(1.-smoothstep(.71,.98,max(abs(clip.x),abs(clip.y))));
  if(strength<=0.)return 1.;
  vec3 uv=clip*.5+.5;
  uv.z-=(.039+.14*(1.-lit))/${range}.;
  float sum=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    sum+=texture(slabDepth,vec3(uv.xy+vec2(float(x),float(y))*.82/${side}.,uv.z));
  }
  return mix(1.,sum/9.,strength);
}`;
