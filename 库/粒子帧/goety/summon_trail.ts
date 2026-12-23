// anim extract --particle-frames 生成，别手改：粒子 goety:summon_trail 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/goety/particles/summon_trail sha256 c6c1ce2ff7682163132846550fa21dcb76d5477e3e9fef0841410f1b813be3a3
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/法术/goety/particle/summon_0';
import frame1 from 'asset:贴图/法术/goety/particle/summon_1';
import frame2 from 'asset:贴图/法术/goety/particle/summon_2';
import frame3 from 'asset:贴图/法术/goety/particle/summon_3';

const animFrames: readonly Png[] = [frame0, frame1, frame2, frame3].map(png);
export default animFrames;
