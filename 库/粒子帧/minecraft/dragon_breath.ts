// anim extract --particle-frames 生成，别手改：粒子 minecraft:dragon_breath 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/minecraft/particles/dragon_breath sha256 ad969c88620ee37160cadfbdbf4b19668dfa4dad59052719fed876e2f4f346c5
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/特效/粒子/generic_5';
import frame1 from 'asset:贴图/特效/粒子/generic_6';
import frame2 from 'asset:贴图/特效/粒子/generic_7';

const animFrames: readonly Png[] = [frame0, frame1, frame2].map(png);
export default animFrames;
