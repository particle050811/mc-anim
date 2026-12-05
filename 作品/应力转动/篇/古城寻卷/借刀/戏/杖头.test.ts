import { expect, test } from 'vitest';
import * as THREE from 'three';
import { handMatrix } from '@库/角色/骨架.tsx';
import { ARTIFICER_CANE_GRIP_Y } from '@库/物品/匠师之杖.tsx';
import { liuStaffQuat } from '../../../../角色/追兵.tsx';
import { liuHeight, liuHoldStaff } from '../../../../角色/追兵姿势.ts';
import { CANE_GRIP_Y, liuStaffHead } from './杖头.ts';
import * as m6 from './06-迫击炮.ts';

// 和 追兵.tsx 渲染时的挂法逐点比：借刀里刘心忠都画成 jointed
test('杖头和画面上那根杖对得上', () => {
  expect(CANE_GRIP_Y).toBe(ARTIFICER_CANE_GRIP_Y);
  for (let a = 0; a < 9; a += 0.37) {
    const st = m6.liuAt(a);
    const held = { ...liuHoldStaff(st.pose), elbowR: st.pose.elbowR };
    const q = liuStaffQuat(held, st.staffSide);
    const v = new THREE.Vector3(0, 0, 20.5 - ARTIFICER_CANE_GRIP_Y).applyQuaternion(q).applyMatrix4(handMatrix(held, liuHeight, 'R'));
    const mine = liuStaffHead(st);
    expect(Math.hypot(mine[0] - v.x, mine[1] - v.y, mine[2] - v.z)).toBeLessThan(0.01);
  }
});
