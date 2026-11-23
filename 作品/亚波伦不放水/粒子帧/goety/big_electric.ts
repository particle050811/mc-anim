// anim extract --particle-frames 生成，别手改：粒子 goety:big_electric 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/goety/particles/big_electric sha256 fe41fcca0d2664d25dd770f504d82f2c025e8678d8b3f1c8ba098d8189b0817c
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/法术/goety/particle/big_electric_1';
import frame1 from 'asset:贴图/法术/goety/particle/big_electric_2';
import frame2 from 'asset:贴图/法术/goety/particle/big_electric_3';

const animFrames: readonly Png[] = [frame0, frame1, frame2].map(png);
export default animFrames;
