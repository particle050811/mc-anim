// anim extract --particle-frames 生成，别手改：粒子 goety:electric 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/goety/particles/electric sha256 637d42c90488ee1c604d8bba79df2ec6490a53346fff873475b48ad16606d094
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/法术/goety/particle/electric_1';
import frame1 from 'asset:贴图/法术/goety/particle/electric_2';
import frame2 from 'asset:贴图/法术/goety/particle/electric_3';
import frame3 from 'asset:贴图/法术/goety/particle/electric_4';
import frame4 from 'asset:贴图/法术/goety/particle/electric_5';
import frame5 from 'asset:贴图/法术/goety/particle/electric_6';
import frame6 from 'asset:贴图/法术/goety/particle/electric_7';
import frame7 from 'asset:贴图/法术/goety/particle/electric_8';
import frame8 from 'asset:贴图/法术/goety/particle/electric_9';
import frame9 from 'asset:贴图/法术/goety/particle/electric_10';
import frame10 from 'asset:贴图/法术/goety/particle/electric_11';
import frame11 from 'asset:贴图/法术/goety/particle/electric_12';
import frame12 from 'asset:贴图/法术/goety/particle/electric_13';
import frame13 from 'asset:贴图/法术/goety/particle/electric_14';
import frame14 from 'asset:贴图/法术/goety/particle/electric_15';
import frame15 from 'asset:贴图/法术/goety/particle/electric_16';

const animFrames: readonly Png[] = [frame0, frame1, frame2, frame3, frame4, frame5, frame6, frame7, frame8, frame9, frame10, frame11, frame12, frame13, frame14, frame15].map(png);
export default animFrames;
