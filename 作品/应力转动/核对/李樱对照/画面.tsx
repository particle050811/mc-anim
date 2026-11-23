// 李樱对照的画面：照旧项目 模型/角色/李樱对照.tsx 原样抄（机位、灯光、姿势、白底一字不改），帧号换成视图表。
// 核对-角色包 的 李樱-站姿正面、李樱-站姿斜侧 就是这里第 3、6 个视图（核对段之间不许互引，那边留着自己的一份）。
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { CheckCanvas, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { rad } from '@engine/core/数学.ts';
import { LiYing } from '@库/角色/李樱.tsx';
import { CENTER_Z, pageHeight, pageWidth, SPAN, type View, views } from './视图.ts';

// 平行投影用正交相机的等效做法：机位拉远、视角收窄
const Rig: React.FC<{ view: View }> = ({ view }) => {
  const { camera, gl } = useThree();
  gl.toneMapping = THREE.NeutralToneMapping;
  const cam = camera as THREE.PerspectiveCamera;
  const fov = view.ortho ? 0.5 : 14;
  const span = view.span ?? SPAN;
  const cz = view.centerZ ?? CENTER_Z;
  const cx = view.centerX ?? 0;
  const dist = span / 2 / Math.tan(rad(fov / 2));
  const azimuth = rad(view.az);
  const elevation = rad(view.el);
  // 场景坐标（Z 朝上）→ three.js 坐标（Y 朝上）：(x, y, z) → (x, z, -y)
  const sx = dist * Math.cos(elevation) * Math.sin(azimuth);
  const sy = dist * Math.cos(elevation) * Math.cos(azimuth);
  const sz = cz + dist * Math.sin(elevation);
  cam.fov = fov;
  cam.near = Math.max(0.1, dist - 5);
  cam.far = dist + 5;
  cam.position.set(cx + sx, sz, -sy);
  cam.lookAt(cx, cz, 0);
  cam.updateProjectionMatrix();
  return null;
};

const picture: React.FC = () => {
  const view = useCheckView(views);
  // 主光跟着机位转（从机位左上方打），三个视角都是正面受光，和设定图一致。
  // 强度配成正对机位的面受光系数约 1（环境光 0.55 + 主光 0.6 × cos 夹角 0.74），出图颜色可直接和设定图比
  const k = rad(view.az + 25);
  const key: [number, number, number] = [Math.sin(k) * 3.3, Math.cos(k) * 3.3, 2.3]; // 离人 4 格：投影相机要把整个人装进去
  return (
    <AbsoluteFill style={{ background: '#ffffff' }}>
      {/* 开自投影：发片下沿、带扣、齿轮的厚度正对机位时靠投在下面的影子才看得出 */}
      <CheckCanvas width={pageWidth} height={pageHeight} shadows="percentage" background="#ffffff">
        <Rig view={view} />
        <ZUp>
          <ambientLight intensity={0.55 * Math.PI} />
          <directionalLight
            position={key}
            intensity={0.6 * Math.PI}
            castShadow
            shadow-mapSize={[4096, 4096]}
            shadow-bias={-0.0004}
            shadow-normalBias={0.004}
            shadow-camera-left={-2.2}
            shadow-camera-right={2.2}
            shadow-camera-top={2.2}
            shadow-camera-bottom={-2.2}
            shadow-camera-near={0.1}
            shadow-camera-far={10}
          />
          <LiYing pose={view.pose} />
        </ZUp>
      </CheckCanvas>
    </AbsoluteFill>
  );
};

export default picture;
