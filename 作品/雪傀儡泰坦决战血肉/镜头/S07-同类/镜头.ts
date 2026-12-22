// S07 同类：同一个站位，敌人换成七八只被血肉吞掉的雪傀儡。主角是画面里唯一干净的东西，身上的光更亮一档。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { flashIn } from '../../手书/卡点.ts';
import { defineShot } from '../../手书/镜头.ts';
import { lightEnemies } from '../../生物/补光.ts';
import { faceCam, faceLook } from '../对峙机位.ts';

export default defineShot({
  key: 'S07-同类',
  bar: 7,
  beats: 4,
  terrain: fleshLand,
  stage: stages.standoff,
  frame: (clock) => ({ cam: faceCam(clock), look: flashIn(lightEnemies(mixLook(faceLook(1.2), { sun: { dir: [0.75, 0.5, 0.45], strength: 0.7 } })), clock.sec, { hold: 0.17, fade: 0.4 }) }),
});
