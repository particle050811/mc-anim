// 剑技闪光片的数据形状（纯模块）：夜幕 Effekseer 贴图（Star 四芒星、Burst01 尖刺爆开、Halo 放射环、Line1 双细亮线）贴在朝镜头的方片上，乘色加在画面上。
// 画在 闪光.tsx（`Flares`）。坐标：场景坐标（格）。
import type { V3 } from '../../../engine/core/坐标.ts';
import type { Rgb } from '../命中火花状态.ts';

export type FlareTex = 'Star' | 'Burst01' | 'Halo' | 'Line1';
/** 一片闪光：at 中心；size 半边长（格，贴图正方形的一半；Line1 是半宽）；rot 绕视线转（弧度）；
 *  to：给了就是从 at 拉到 to 的一条（Line1 用，方片长轴顺着这段在屏幕上的投影）；bias：往镜头拉近多少格再测深度 */
export type Flare = { tex: FlareTex; at: V3; to?: V3; size: number; rot?: number; color: Rgb; alpha: number; bias?: number };
