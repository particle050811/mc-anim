// anim extract --particle-frames 生成，别手改：粒子 goety:mine_pulse 的贴图帧，照粒子定义 textures 的顺序（同一张贴图出现几次就排几次）。
// 定义 数据/法术/goety/particles/mine_pulse sha256 78af1d317bcd19e9b7601a00580983c6a1d961304892720f802ebdd119e80e5e
import { png, type Png } from '@engine/model/贴图.ts';
import frame0 from 'asset:贴图/法术/goety/particle/mine_pulse';
import frame1 from 'asset:贴图/法术/goety/particle/mine_pulse2';
import frame2 from 'asset:贴图/法术/goety/particle/mine_pulse3';
import frame3 from 'asset:贴图/法术/goety/particle/mine_pulse4';

const animFrames: readonly Png[] = [frame0, frame1, frame2, frame3].map(png);
export default animFrames;
