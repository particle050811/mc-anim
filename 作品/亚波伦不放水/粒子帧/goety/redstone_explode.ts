// anim extract --particle-frames 生成，别手改：粒子 goety:redstone_explode 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/goety/particles/redstone_explode sha256 2b25dd669e0a4bbf1ee552b3672d59fd4204358cc9d4bdf5d590911829780e47
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/特效/粒子/generic_7';
import frame1 from 'asset:贴图/特效/粒子/generic_6';
import frame2 from 'asset:贴图/特效/粒子/generic_5';
import frame3 from 'asset:贴图/特效/粒子/generic_4';
import frame4 from 'asset:贴图/特效/粒子/generic_3';
import frame5 from 'asset:贴图/特效/粒子/generic_2';
import frame6 from 'asset:贴图/特效/粒子/generic_1';
import frame7 from 'asset:贴图/特效/粒子/generic_0';

const animFrames: readonly Png[] = [frame0, frame1, frame2, frame3, frame4, frame5, frame6, frame7].map(png);
export default animFrames;
