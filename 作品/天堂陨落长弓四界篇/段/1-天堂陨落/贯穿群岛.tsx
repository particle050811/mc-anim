// 直击区的盒子由本段接管。入射前和远处翻覆的陆架沿用天境原画，箭雨和再入依旧引用同一批原始地形。
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import * as T from 'three';
import { smoothstep } from '@engine/core/数学.ts';
import { scars } from '../../场/1-天陨/地壳.ts';
import { geometryOf } from '../../场/1-天陨/天境群岛.tsx';
import { shelfLayer } from '../../场/1-天陨/体积云.tsx';
import { fractureField } from './岩层切分.ts';
import { islandRig } from './板块运动.ts';
import { fractureMaterial } from './断口光.ts';

type FieldMesh = T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;

function install(root: T.Group) {
  // 和本段同级、进入云遮挡层的不透明岛体只有实地批次，远岛是半透明的独立批次。
  const field = root.parent?.children.find((obj): obj is FieldMesh =>
    obj instanceof T.Mesh && obj.layers.isEnabled(shelfLayer) && obj.material instanceof T.ShaderMaterial &&
    !obj.material.transparent && obj.geometry instanceof T.InstancedBufferGeometry);
  if (!field) throw Error('天堂陨落缺少实地岛体');
  const original = field.geometry;
  const read = (name: string) => original.getAttribute(name).array as Float32Array;
  const { unbroken, debris, pieces } = fractureField({
    site: read('site'), extent: read('extent'), skin: read('skin'), slab: read('slab'), burst: read('burst'),
  });
  const rig = islandRig(pieces);
  const geometry = geometryOf(debris);
  const { material, shadow, faults } = fractureMaterial(field.material, rig.poses, geometry, debris);
  const rock = new T.Mesh(geometry, material);
  rock.frustumCulled = false;
  rock.layers.enable(shelfLayer);
  const shelf = geometryOf(unbroken);
  field.geometry = shelf;
  root.add(rock);
  return {
    update(gl: T.WebGLRenderer, sec: number) {
      rig.update(sec);
      shadow.update(gl, sec);
    },
    dispose() {
      field.geometry = original;
      root.remove(rock);
      shelf.dispose();
      rock.geometry.dispose();
      rock.material.dispose();
      shadow.dispose();
      faults.dispose();
      rig.poses.dispose();
    },
  };
}

export function IslandFracture({ sec }: { sec: number }) {
  const root = useRef<T.Group>(null);
  const field = useRef<ReturnType<typeof install> | null>(null);
  useLayoutEffect(() => {
    const batch = install(root.current!);
    field.current = batch;
    return () => {
      field.current = null;
      batch.dispose();
    };
  }, []);
  // 先更新岩块，再画体积云的深度，最后主相机出图。
  useFrame(({ gl }) => field.current?.update(gl, sec), -.1);
  const age = sec - scars('sky')[0].at;
  // 冲击余光从蜂巢碎片侧后方扫过。仅照近处的模组实体，保留暗面的焦痕。
  const flare = smoothstep(.038, .15, age) * (1 - smoothstep(.23, .52, age));
  return <group ref={root}>
    <pointLight position={[-5.6, 13.8, 4.8]} color="#8edcff" distance={26} intensity={810 * flare}/>
    <pointLight position={[9.1, 7, -9.6]} color="#ffad93" distance={21} intensity={675 * flare}/>
  </group>;
}
