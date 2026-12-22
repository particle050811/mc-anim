// S05 肉畜：高潮一第一下。上一镜压到全黑，第 1 拍主角身上的光一下亮起来，照出前方黑暗里一排血肉牛、猪、羊、鸡，只露红眼和一侧红光。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { fromBlack } from '../../演出/卡点.ts';
import { beatAt } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { lightHerd } from '../../生物/补光.ts';
import { faceCam, faceLook } from '../对峙机位.ts';

export default defineShot({
  key: 'S05-肉畜',
  bar: 5,
  beats: 4,
  terrain: fleshLand,
  stage: stages.faceoff,
  frame: (clock) => ({
    cam: faceCam(clock, { hits: [beatAt(5), beatAt(5, 3)], shake: 0.07 }),
    // 灯刚亮那一下过一点，随后落稳
    look: fromBlack(lightHerd(faceLook(0.55 + 0.5 * Math.exp(-clock.sec / 0.18))), clock.sec, 0.12),
  }),
});
