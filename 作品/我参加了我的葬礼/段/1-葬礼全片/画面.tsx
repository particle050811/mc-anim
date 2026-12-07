// 1-葬礼全片主画面：串接 8 镜 2.5D 类 Live2D 手书场景、跨镜光学云雾转场层、电影级逐字歌词层与优雅 2.35:1 微宽银幕暗边。
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { LyricOverlay } from '../../画面/歌词层.tsx';
import { Shot1Funeral, Shot2GazeBody, Shot3Stillness, Shot4HardcoreFall } from '../../画面/镜1至镜4.tsx';
import { SeamlessTransitionVeil, Shot5And6TimeLapse, Shot7AscendDissolve, Shot8SakuraFinale } from '../../画面/镜5至镜8.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

export default definePicture(seg, soundUrl, () => {
  const { sec, events, segment } = useSeg(seg);
  const totalSec = segment.sec;

  return (
    <AbsoluteFill style={{ background: '#07090f', overflow: 'hidden' }}>
      {/* 8 个连续运镜大镜按时间窗渲染，相邻镜保留 0.25–0.35s 动量交叠区 */}
      <Shot1Funeral sec={sec} endSec={events.shot2} />
      <Shot2GazeBody sec={sec} startSec={events.shot2} endSec={events.shot3} />
      <Shot3Stillness sec={sec} startSec={events.shot3} endSec={events.shot4} />
      <Shot4HardcoreFall sec={sec} startSec={events.shot4} endSec={events.shot5} />
      <Shot5And6TimeLapse sec={sec} start5Sec={events.shot5} start6Sec={events.shot6} end6Sec={events.shot7} />
      <Shot7AscendDissolve sec={sec} startSec={events.shot7} endSec={events.shot8} />
      <Shot8SakuraFinale sec={sec} startSec={events.shot8} totalSec={totalSec} />

      {/* 跨镜无缝光学云雾与金色逆光转场层 */}
      <SeamlessTransitionVeil
        sec={sec}
        t12={events.shot2}
        t23={events.shot3}
        t45={events.shot5}
        t67={events.shot7}
        t78={events.shot8}
      />

      {/* 剧场版逐字墨迹歌词与极淡出处署名条 */}
      <LyricOverlay sec={sec} totalSec={totalSec} />
    </AbsoluteFill>
  );
});
