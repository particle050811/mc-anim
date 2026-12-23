// anim extract --particle-frames 生成，别手改：粒子 goety:bullet_effect 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/goety/particles/bullet_effect sha256 f8c8d4c510c1052bfe73c153d4f1b1461bfeea4384008d11d2b8a8d7afc2e840
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/法术/goety/particle/bullet_effect7';
import frame1 from 'asset:贴图/法术/goety/particle/bullet_effect6';
import frame2 from 'asset:贴图/法术/goety/particle/bullet_effect5';
import frame3 from 'asset:贴图/法术/goety/particle/bullet_effect4';
import frame4 from 'asset:贴图/法术/goety/particle/bullet_effect3';
import frame5 from 'asset:贴图/法术/goety/particle/bullet_effect2';
import frame6 from 'asset:贴图/法术/goety/particle/bullet_effect1';

const animFrames: readonly Png[] = [frame0, frame1, frame2, frame3, frame4, frame5, frame6].map(png);
export default animFrames;
