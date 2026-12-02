// 娜迦庭院挪门（用户 10-08 要门挪近一半）：网格里的返回传送门 2×2 连外圈 4×4 的草方块和花（连下面那层泥土，门坑底是它的顶面）原样平移 `portalShift` 到东边 33 格（游戏 x 128～131）；
// 那里草地比旧门一带低一格，所以同时往下挪一格。新位置原来的草面、花草藏掉（`newPortalHide`）；旧门那块藏掉（`oldPortalHide`）后露的洞，抄东边 6 格直道上同样高的平草地补上（`patchSource`）。
// 盒子都是网格本地坐标（x 东、y 北、z 上，原点 = 网格原点，方块边界在 x、y 上是半格）。叠画网格（娜迦庭院.tsx）和贴进覆盖层（地点/地形改动.ts）共用
import type { V3 } from '@engine/model/parts.tsx';

export const portalShift: V3 = [33, 0, -1];
export const portalBox = [-169.5, -2.5, -1, -165.5, 1.5, 2]; // 游戏 x 95～98、z 487～490、y 4～6（花在 y 6）
export const oldPortalHide = [-169.5, -2.5, 0, -165.5, 1.5, 2];
export const newPortalHide = [portalBox[0]! + portalShift[0], portalBox[1]!, -1, portalBox[3]! + portalShift[0], portalBox[4]!, 1];
export const patchShift: V3 = [-6, 0, 0];
export const patchSource = [oldPortalHide[0]! - patchShift[0], oldPortalHide[1]!, oldPortalHide[2]!, oldPortalHide[3]! - patchShift[0], oldPortalHide[4]!, oldPortalHide[5]!];
