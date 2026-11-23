// anim extract --particle-frames 生成，别手改：粒子 minecraft:soul 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/minecraft/particles/soul sha256 0f6982dd746707454c735e83711b95e503d7b00ef7300250ead1c44559a830df
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/法术/minecraft/particle/soul_0';
import frame1 from 'asset:贴图/法术/minecraft/particle/soul_1';
import frame2 from 'asset:贴图/法术/minecraft/particle/soul_2';
import frame3 from 'asset:贴图/法术/minecraft/particle/soul_3';
import frame4 from 'asset:贴图/法术/minecraft/particle/soul_4';
import frame5 from 'asset:贴图/法术/minecraft/particle/soul_5';
import frame6 from 'asset:贴图/法术/minecraft/particle/soul_6';
import frame7 from 'asset:贴图/法术/minecraft/particle/soul_7';
import frame8 from 'asset:贴图/法术/minecraft/particle/soul_8';
import frame9 from 'asset:贴图/法术/minecraft/particle/soul_9';
import frame10 from 'asset:贴图/法术/minecraft/particle/soul_10';

const animFrames: readonly Png[] = [frame0, frame1, frame2, frame3, frame4, frame5, frame6, frame7, frame8, frame9, frame10].map(png);
export default animFrames;
