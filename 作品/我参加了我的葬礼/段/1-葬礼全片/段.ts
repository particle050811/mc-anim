// 1-葬礼全片：18.60 秒完整一气呵成手书 MV 主段（0–17.64s 8 镜严格卡 109.09 BPM 小节强拍，17.64–18.60s 静默樱花余韵）。
// 整支 MV 合在单段内实现零断层的跨镜动量衔接、连续 60fps 粒子物理流与同构图时光叠化。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from '../../场/1-葬礼/时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: 'opening',
  end: 'codaEnd',
  soundTable,
  name: '1-葬礼全片',
});
