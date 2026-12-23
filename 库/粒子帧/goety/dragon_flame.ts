// anim extract --particle-frames 生成，别手改：粒子 goety:dragon_flame 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/goety/particles/dragon_flame sha256 8a6de3c145d49bf12eb11f11a2019ab1eccb6c0e58d2784418668b26cb10c584
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/法术/goety/particle/big_soul_fire_1';
import frame1 from 'asset:贴图/法术/goety/particle/big_soul_fire_2';
import frame2 from 'asset:贴图/法术/goety/particle/big_soul_fire_3';
import frame3 from 'asset:贴图/法术/goety/particle/big_soul_fire_4';
import frame4 from 'asset:贴图/法术/goety/particle/big_soul_fire_5';
import frame5 from 'asset:贴图/法术/goety/particle/big_soul_fire_6';
import frame6 from 'asset:贴图/法术/goety/particle/big_soul_fire_7';
import frame7 from 'asset:贴图/法术/goety/particle/big_soul_fire_8';

const animFrames: readonly Png[] = [frame0, frame1, frame2, frame3, frame4, frame5, frame6, frame7].map(png);
export default animFrames;
