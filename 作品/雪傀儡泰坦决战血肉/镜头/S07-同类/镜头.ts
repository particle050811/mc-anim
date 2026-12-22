// S07 同类：同一个站位，敌人换成七八只被血肉吞掉的雪傀儡。主角是画面里唯一干净的东西，身上的光更亮一档。末尾压黑，再亮起来敌人就不见了。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../演出/布光.ts';
import { blackOut } from '../../演出/卡点.ts';
import { defineShot } from '../../演出/镜头.ts';
import { lightVictims } from '../../生物/补光.ts';
import { faceCam, faceLook } from '../对峙机位.ts';

export default defineShot({
  key: 'S07-同类',
  bar: 7,
  beats: 4,
  terrain: fleshLand,
  stage: stages.faceoff,
  frame: (clock) => ({ cam: faceCam(clock), look: blackOut(lightVictims(mixLook(faceLook(0.7), { sun: { dir: [0.75, 0.5, 0.45], strength: 0.7 } })), clock.left, { hold: 0.05, fade: 0.34 }) }),
});
