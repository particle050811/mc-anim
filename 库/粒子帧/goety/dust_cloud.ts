// anim extract --particle-frames 生成，别手改：粒子 goety:dust_cloud 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/goety/particles/dust_cloud sha256 9a1bf21248d2592127050d60597d3a3177923dc7b657d66c03fb33835623e333
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/法术/goety/particle/cult_spell_0';
import frame1 from 'asset:贴图/法术/goety/particle/cult_spell_1';
import frame2 from 'asset:贴图/法术/goety/particle/cult_spell_2';
import frame3 from 'asset:贴图/法术/goety/particle/cult_spell_3';
import frame4 from 'asset:贴图/法术/goety/particle/cult_spell_4';
import frame5 from 'asset:贴图/法术/goety/particle/cult_spell_5';
import frame6 from 'asset:贴图/法术/goety/particle/cult_spell_6';
import frame7 from 'asset:贴图/法术/goety/particle/cult_spell_7';

const animFrames: readonly Png[] = [frame0, frame1, frame2, frame3, frame4, frame5, frame6, frame7].map(png);
export default animFrames;
