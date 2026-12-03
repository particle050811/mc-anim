// 侧倾：整个人绕面朝的方向（前后轴）倒向一边，骨架（骨架.tsx）自己没有这个转法（只有以髋为轴的前倾 pitch、绕竖轴的 yaw）。
// 急转往弯里倒、侧翻、被打飞时横着翻滚用（库/角色/疾跑.ts、借刀/动作/）。包在角色组件外面：子节点照常按 pose 摆在世界里，这里绕 pose.loc 往上 pivot 格那一点、沿 pose.yaw 的前方转。
// bank 正 = 往左倒（和 yaw 一样正 = 左）。bank 是 0 时不包任何东西，画面和不包一样。
import React from 'react';
import * as THREE from 'three';

type Placed = { loc: readonly number[]; yaw?: number };
/** 侧倾的变换（世界里）：手里的东西、刀光要跟着倒的，用它乘在 handMatrix 外面 */
export const bankMatrix = (pose: Placed, bank: number, pivot = 0): THREE.Matrix4 => {
  if (!bank) return new THREE.Matrix4();
  const [x, y, z] = [pose.loc[0]!, pose.loc[1]!, pose.loc[2]! + pivot];
  const yaw = ((pose.yaw ?? 0) * Math.PI) / 180;
  return new THREE.Matrix4()
    .makeTranslation(x, y, z)
    .multiply(new THREE.Matrix4().makeRotationZ(yaw))
    .multiply(new THREE.Matrix4().makeRotationY((-bank * Math.PI) / 180))
    .multiply(new THREE.Matrix4().makeRotationZ(-yaw))
    .multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z));
};

/** pivot：转轴离脚底多高（格）。急转倒在脚底（0），空中翻滚绕身子中间（约 0.9） */
export const Banked: React.FC<{ pose: Placed; bank?: number; pivot?: number; children?: React.ReactNode }> = ({ pose, bank = 0, pivot = 0, children }) =>
  bank ? (
    <group matrix={bankMatrix(pose, bank, pivot)} matrixAutoUpdate={false}>
      {children}
    </group>
  ) : (
    <>{children}</>
  );
