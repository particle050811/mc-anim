// 从真实顶层逐格拆下，裂口先于周边岩片落下。只有进入洞口的材料进入这个批次。
// 谱面负秒只用于过场，碎块从穹顶受击时起算。视点沿用地形选区使用的相机。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { blockAtlas, blockAtlasGlsl } from '@engine/voxel/真实方块图集.ts';
import { textureNames } from '@engine/voxel/真实方块表.ts';
import { shots } from './地形.ts';
import { roofDepthTime, undersideDelay } from './贯通时序.ts';
import { roofCells, roofHeight } from './穹顶岩层.ts';

const stoneTiles=[
  'minecraft:block/bedrock','minecraft:block/netherrack','minecraft:block/nether_gold_ore',
  'minecraft:block/nether_quartz_ore','tconstruct:block/cobalt_ore','minecraft:block/magma','minecraft:block/lava_still',
];

type Rock={
  at:number; pos:T.Vector3; axis:T.Vector3; vel:T.Vector3; spin:number; drag:number;
  tile:number; fraction:number; heat:number; life:number; turn:number;
};

function breakPlan(){
  const chunks:Rock[]=[];
  const byDepth=Array.from({length:33},(_,depth)=>roofDepthTime(depth));
  const rand=mulberry32(340883);
  const axis=()=>new T.Vector3(rand()-.5,rand()-.5,rand()-.5).normalize();
  roofCells((x,y,z,tile)=>{
    const r=Math.hypot(x,z),depth=roofHeight-y;
    const fissure=Math.sin(2.3*x+1.46*z)+.68*Math.sin(x*.53+z*1.75);
    const release=byDepth[depth-.5]+Math.max(0,(r/8)**1.66*.097+.007*fissure+.012*rand());
    const a=(r>.3?Math.atan2(z,x):rand()*Math.PI*2)+.55*(rand()-.5);
    const flank=smoothstep(2,6.8,r);
    const push=(1-flank)*(22+21*rand())-flank*(1.4+3.1*rand());
    const slab=r>3.3&&rand()<.108;
    const speed=(57+rand()*43+depth*1.07)*(slab?.73:1);
    const mass=slab?.63+.36*rand():.076+.371*rand()**2;
    chunks.push({at:release,pos:new T.Vector3(x,y,z),axis:axis(),tile,
      vel:new T.Vector3(Math.cos(a)*push,-speed,Math.sin(a)*push),
      drag:1.45+.92*rand(),spin:(rand()-.5)*(slab?15:44),turn:Math.floor(4*rand()),
      fraction:mass,heat:(.14+.92*rand()**2)*(1.28-.64*flank),
      life:(slab?.42:.17)+.21*rand()});
  });
  // 灼熔的小滴只由断面下缘甩出，不在地面安排第二个爆点。
  for(let i=0;i<360;i++){
    const a=rand()*Math.PI*2, r=2.8+rand()*3.1, out=4.3+rand()*19.5;
    const size=.039+.177*rand()**3;
    chunks.push({at:undersideDelay+.024+.121*rand(),pos:new T.Vector3(r*Math.cos(a),56.6-1.62*rand(),r*Math.sin(a)),
      vel:new T.Vector3(out*Math.cos(a),-29-38*rand(),out*Math.sin(a)),axis:axis(),tile:rand()<.42?5:6,
      drag:1.3+1.1*rand(),spin:(rand()-.5)*29,turn:Math.floor(4*rand()),
      fraction:size,heat:.72+.64*rand(),life:.22+.25*rand()});
  }
  return chunks;
}

// t 采用局部秒。方向只在脱落时决定，之后按指数阻力积分，重力始终朝下。
function place(q:Rock,t:number,eye:T.Vector3,p:T.Vector3){
  const age=t-q.at,drop=q.tile>=5;
  if(age>=q.life||(drop&&age<0))return 0;
  if(age<0){p.copy(q.pos);return 1;}
  const u=age;
  const travel=-Math.expm1(-q.drag*u)/q.drag;
  p.copy(q.pos).addScaledVector(q.vel,travel);
  p.y-=22*u*u;
  const breakUp=smoothstep(.004,.069,u);
  const span=drop?q.fraction*smoothstep(0,.012,u):1-(1-q.fraction)*breakUp;
  const fade=1-smoothstep(q.life*.53,q.life,u);
  const gap=p.distanceTo(eye);
  // 出洞时前景只留掠过的焦边，不让一颗贴镜焦块遮满落区。
  return Math.min(span*fade,.139*gap)*smoothstep(1.36,4.2,gap);
}

function makeRoof(){
  const chunks=breakPlan();
  const tiles=stoneTiles.map(name=>{
    const id=textureNames.indexOf(name);
    if(id<0)throw new Error('穹顶原方块贴图缺失 '+name);
    return id;
  });
  const atlas=blockAtlas();
  const geom=new T.BoxGeometry();
  const tile=new T.InstancedBufferAttribute(new Float32Array(chunks.length*4),4);
  tile.setUsage(T.DynamicDrawUsage);
  geom.setAttribute('roofTile',tile);
  const mat=new T.MeshLambertMaterial();
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{roofAtlas:{value:atlas.original},roofCell:{value:atlas.cell}});
    shader.vertexShader='attribute vec4 roofTile; varying vec4 blackRock; varying vec2 roofUv;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        blackRock=roofTile;
        vec2 u=uv;
        if(roofTile.w>1.5)u=1.-u;
        if(mod(roofTile.w,2.)>.5)u=vec2(1.-u.y,u.x);
        roofUv=u;`);
    shader.fragmentShader='uniform sampler2D roofAtlas; uniform float roofCell; varying vec4 blackRock; varying vec2 roofUv;\n'
      +blockAtlasGlsl()+'\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        float footprint=max(length(dFdx(roofUv)),length(dFdy(roofUv)));
        float lod=clamp(log2(max(.001,footprint*roofCell)),0.,log2(roofCell));
        vec3 rock=textureLod(roofAtlas,atlasUv(blackRock.x,roofUv),lod).rgb;
        vec2 edge=min(roofUv,1.-roofUv);
        float rim=1.-smoothstep(.0,.079,min(edge.x,edge.y));
        float grain=clamp(dot(rock,vec3(.52,.29,.19))*3.,.02,1.);
        diffuseColor.rgb*=rock*(1.-.39*blackRock.y);
        totalEmissiveRadiance+=vec3(1.78,.31,.023)*blackRock.y*(.036+.52*rim+.15*grain);
        totalEmissiveRadiance+=vec3(3.75,1.54,.22)*rock*blackRock.z;`);
  };
  mat.customProgramCacheKey=()=> '天陨穹顶地层';
  const mesh=new T.InstancedMesh(geom,mat,chunks.length);
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const temp=new T.Object3D();
  const update=(t:number,eye:T.Vector3)=>{
    let count=0;
    for(const q of chunks){
      const size=place(q,t,eye,temp.position);
      if(size<.002)continue;
      const dt=t-q.at;
      temp.scale.setScalar(size);
      temp.quaternion.setFromAxisAngle(q.axis,q.spin*Math.max(0,dt));
      temp.updateMatrix();
      const hot=q.heat*smoothstep(0,.020,dt)*(1-smoothstep(.045,q.life,dt));
      tile.setXYZW(count,tiles[q.tile],hot,q.tile>=5?hot:0,q.turn);
      mesh.setMatrixAt(count++,temp.matrix);
    }
    mesh.count=count;
    mesh.instanceMatrix.needsUpdate=true;
    tile.needsUpdate=true;
  };
  return {mesh,update,dispose:()=>{geom.dispose();mat.dispose();mesh.dispose();}};
}

export function FallingRoof({age,sec}:{age:number;sec:number}){
  const part=useMemo(makeRoof,[]);
  useEffect(()=>()=>part.dispose(),[part]);
  part.update(age,new T.Vector3(...shots('nether',sec).eye));
  return <primitive object={part.mesh}/>;
}
