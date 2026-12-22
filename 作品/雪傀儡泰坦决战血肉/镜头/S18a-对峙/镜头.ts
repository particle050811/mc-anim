// S18a 对峙：大全景，左边泰坦的背影，右边整座血肉巨山，中间是暴雪和飞起的碎块。两边反着摆。
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import type { Lamp, Look } from '../../手书/布光.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

const [bx] = battleMountain.base;
/**
 * 远看巨山的打光，决战的大全景共用。三渲二的主光只分受光、背光两档：照决战原来的光向，朝左、朝镜头、朝天三面全在受光面，远看是一整片暗红
 * （用户问过「为什么方块边缘都没有渲染出来，看起来像糊在一起」）。主光挪到左后上方，朝镜头的面落进暗部，一格格台阶就分出来了。
 */
export const mountainSun: Look['sun'] = { dir: [-0.8, 0.26, 0.54], color: '#e4efff', strength: 1.25 };
/** 左上一盏冷光再压一道亮边；品红灯放在山肚子里，半径够不着外皮，只有凹进去的孔洞亮 */
export const mountainLamps = (cold = 1, glow = 1): Lamp[] => [
  { pos: [bx - 130, 40, 236], radius: 300, color: '#a9c8ff', strength: 2.2 * cold, wrap: 0 },
  { pos: [bx, 0, 26], radius: 54, color: '#ff3fae', strength: 4 * glow, wrap: 1 },
  { pos: [bx, 0, 72], radius: 38, color: '#ff3fae', strength: 5 * glow, wrap: 1 },
  { pos: [bx, 0, 112], radius: 28, color: '#ff3fae', strength: 5 * glow, wrap: 1 },
];

export default defineShot({
  key: 'S18a-对峙',
  bar: 18,
  beats: 2,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [-96, -98, 34], tgt: [battleMountain.base[0] * 0.5, 0, 84], lens: 21 }, clock.k, clock.film, { punch: 0.02, push: 0.05, hits: [beatAt(18, 2)], shake: 1.8 }),
    look: flashIn(battleLook(clock.film, 290, { sun: mountainSun, lamps: [{ pos: [-26, -46, 44], radius: 74, color: '#eaf2ff', strength: 1.7, wrap: 0.25 }, ...mountainLamps()], fog: { far: 620 }, storm: { reach: 160, veil: 0.6 }, ink: { fadeFrom: 200, fadeTo: 620, crease: 0.6 } }, 0.8), clock.sec, { hold: 0.03, fade: 0.11 }),
    near: 0.5,
    far: 1200,
  }),
});
