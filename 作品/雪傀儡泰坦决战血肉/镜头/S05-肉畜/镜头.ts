// S05 肉畜：高潮一第一下。主角背影居中，前方黑暗里一排血肉牛、猪、羊、鸡，只露红眼和一侧红光。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { lightHerd } from '../../生物/补光.ts';
import { faceCam, faceLook } from '../对峙机位.ts';

export default defineShot({
  key: 'S05-肉畜',
  bar: 5,
  beats: 4,
  terrain: fleshLand,
  stage: stages.faceoff,
  frame: (clock) => ({ cam: faceCam(clock, { hits: [beatAt(5, 3)], shake: 0.07 }), look: flashIn(lightHerd(faceLook(0.55)), clock.sec, { hold: 0.17, fade: 0.22 }) }),
});
