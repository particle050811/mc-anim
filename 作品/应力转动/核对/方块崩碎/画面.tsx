// 核对-方块崩碎 的画面：古城4x 画布（夜视光照、全视距）+ 方块崩碎（breaks），段内秒就是崩碎计划的钟；冲撞例子在路径上画一个红线框椭球标身体（胶囊截面大小），不挡后面的洞。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { AncientCity4xCanvas } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { examplePlan, runner } from './例子.ts';
import { timeline } from './视图.ts';

const picture: React.FC = () => {
  const sec = useCurrentSec();
  const { v } = timeline.at(sec);
  const plan = examplePlan();
  const k = (sec - runner.start) / (runner.end - runner.start);
  const body = k >= 0 && k <= 1 ? runner.from.map((a, i) => a + (runner.to[i]! - a) * k) : null;
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <AncientCity4xCanvas cam={v.cam} width={checkAspect.width} height={checkAspect.height} segment="7-1" breaks={{ plan, sec }}>
        {body && (
          <mesh position={body as [number, number, number]} scale={[0.9, 0.9, 1.4]}>
            <sphereGeometry args={[1, 16, 10]} />
            <meshBasicMaterial color="#ff4040" wireframe transparent opacity={0.6} depthWrite={false} />
          </mesh>
        )}
      </AncientCity4xCanvas>
      <CheckLabel title={`${v.name}　${sec.toFixed(2)} 秒`} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
