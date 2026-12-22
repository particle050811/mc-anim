// 核对-生物 的视图：机位、布光直接用各镜头自己的 frame（换回舞台坐标），地形换成 小景.tsx 搭的地面，光上套 生物/补光.ts 建议的几盏灯。
// 每个视图一小节，段里的秒按视图顺着排，film 换回那一镜在全片里的时间，摆动的左右、重音和成片一致。
// 「随拍」「亮相」开头的是亮光、不闪白的样子图：看脚着没着地、逐拍往哪边摆、模型和花纹。
import { barSec, beatAt } from '../../手书/节拍.ts';
import { mixLook, redDark, type Look } from '../../手书/布光.ts';
import type { Shot, ShotClock, ShotFrame } from '../../手书/镜头.ts';
import { sceneStage, stageCam, stageDir, stageLook, type Stage } from '../../手书/舞台.ts';
import s02 from '../../镜头/S02-初染/镜头.ts';
import s03 from '../../镜头/S03-侵蚀/镜头.ts';
import s04 from '../../镜头/S04-深处/镜头.ts';
import s05 from '../../镜头/S05-肉畜/镜头.ts';
import s06 from '../../镜头/S06-肉块/镜头.ts';
import s07 from '../../镜头/S07-同类/镜头.ts';
import s13 from '../../镜头/S13-裂缝/镜头.ts';
import s14 from '../../镜头/S14-双果/镜头.ts';
import s15, { innerGlow } from '../../镜头/S15-吃下/镜头.ts';
import { faceCam } from '../../镜头/对峙机位.ts';
import { lightCrevice, lightEating, lightEnemies, lightFruits, lightGiant, rotLamps, softWalk } from '../../生物/补光.ts';

/** 场景坐标换回这一镜的舞台坐标 */
const homeward = (stage: Stage): Stage => {
  const back = { at: [0, 0, 0] as [number, number, number], heading: -stage.heading };
  const [x, y, z] = stageDir(back, stage.at);
  return { at: [-x, -y, -z], heading: -stage.heading };
};
const view = (shot: Shot, dress: (look: Look, clock: ShotClock) => Look = (look) => look): Shot => ({
  ...shot,
  terrain: null,
  stage: sceneStage,
  frame: (clock) => {
    const f = shot.frame(clock), home = homeward(shot.stage);
    return { ...f, cam: stageCam(home, f.cam), look: dress(stageLook(home, f.look), clock) };
  },
});
const plain = mixLook(redDark, {
  sky: { top: '#6b7fae', horizon: '#c9b7c6', bottom: '#8d7683', strength: 0.9, stars: 0 },
  sun: { dir: [-0.6, -0.55, 0.7], color: '#fff0e2', strength: 0.85 },
  shade: { up: '#b7b9dc', down: '#8a7090', strength: 0.5 },
  fog: { color: '#b9a6b8', near: 25, far: 120, max: 0.7 },
  focus: { dist: 9, depth: 12, blur: 3 },
});
const sheet = (shot: Shot, key: string, frame: (clock: ShotClock) => ShotFrame): Shot => ({ ...shot, key, terrain: null, stage: sceneStage, frame });

export const views: readonly Shot[] = [
  sheet(s05, '随拍-肉畜', (clock) => ({ cam: faceCam(clock, { push: 0, punch: 0 }), look: plain })),
  view(s02, softWalk),
  view(s03, (look, clock) => mixLook(softWalk(look), { lamps: rotLamps(clock.film) })),
  view(s04, softWalk),
  view(s05, (look) => lightEnemies(look)),
  view(s06, (look, clock) => lightGiant(look, clock.film, beatAt(6, 3))),
  view(s07, (look) => lightEnemies(look)),
  view(s13, (look) => lightCrevice(look)),
  view(s14, (look, clock) => lightFruits(look, clock.film, s14.start)),
  view(s15, (look, clock) => lightEating(look, innerGlow(clock.film))),
  sheet(s06, '亮相-肉块', () => ({ cam: { pos: [-3, -1.5, 4.2], tgt: [0.4, 25, 5.2], lens: 44 }, look: mixLook(plain, { focus: { dist: 20, depth: 30 } }) })),
  sheet(s07, '亮相-同类', () => ({ cam: { pos: [0, -3.4, 1.5], tgt: [0, 4, 1.0], lens: 34 }, look: plain })),
];
export const viewAt = (sec: number) => {
  const i = Math.min(views.length - 1, Math.max(0, Math.floor(sec / barSec + 1e-4)));
  return { shot: views[i]!, film: views[i]!.start + (sec - i * barSec) };
};
export const totalSec = views.length * barSec;
