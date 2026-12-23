// anim extract --particle-frames 生成，别手改：粒子 goety:electric_explode 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/goety/particles/electric_explode sha256 b29f082b1fe295a6a31f4ea30e12bec8406045157217d95848428bdbd977d201
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/法术/goety/particle/circle_explode1';
import frame1 from 'asset:贴图/法术/goety/particle/circle_explode2';
import frame2 from 'asset:贴图/法术/goety/particle/circle_explode3';
import frame3 from 'asset:贴图/法术/goety/particle/circle_explode4';
import frame4 from 'asset:贴图/法术/goety/particle/circle_explode5';
import frame5 from 'asset:贴图/法术/goety/particle/circle_explode6';
import frame6 from 'asset:贴图/法术/goety/particle/circle_explode7';
import frame7 from 'asset:贴图/法术/goety/particle/circle_explode8';

const animFrames: readonly Png[] = [frame0, frame1, frame2, frame3, frame4, frame5, frame6, frame7].map(png);
export default animFrames;
