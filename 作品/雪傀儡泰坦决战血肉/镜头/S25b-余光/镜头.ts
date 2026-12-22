// S25b 余光：直接切到山顶那张脸，慢推。眼里的光暗下去，第 4 拍最后亮一下，再下一拍灭掉，跟着压黑。画面和 S25a 同一份。
import { smoothstep } from '@engine/core/数学.ts';
import { stages } from '../../地点/舞台表.ts';
import { blackOut } from '../../演出/卡点.ts';
import { filmSec } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { wideCam } from '../S09-血肉巨山/镜头.ts';
import { dawn, face, peakLand } from '../S25a-雪山/镜头.ts';

export default defineShot({
  key: 'S25b-余光',
  bar: 25,
  beat: 3,
  beats: 0,
  end: filmSec,
  terrain: peakLand,
  stage: stages.wide,
  frame: (clock) => {
    // 机位没挪，换成长焦：脸占画面三分之一，先快后慢地往前
    const wide = wideCam(clock, 0, { punch: 0 });
    return {
      cam: { ...wide, tgt: face, lens: wide.lens * (5.8 + 1.3 * (1 - (1 - smoothstep(-0.6, 1.1, clock.k)) ** 1.5)) },
      look: blackOut(dawn, clock.left, { hold: 0.25, fade: 1.05 }),
      near: 0.3,
      far: 1200,
    };
  },
});
