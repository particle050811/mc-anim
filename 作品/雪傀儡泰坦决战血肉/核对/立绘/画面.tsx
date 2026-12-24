// 核对-立绘：照原版雪傀儡渲染图的角度（俯视 30 度、身子侧 45 度、脸朝画面左下）摆成片里那只泰坦。白底，不带风雪、碎雪和眼里的光。
// 不走 放映.tsx：没有地形，也不要转场。
import { rad } from '@engine/core/数学.ts';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { fromTitan, turnToScene, type Stand, type TitanArm, type TitanPose } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import type { Look } from '../../演出/布光.ts';
import { HandCanvas } from '../../演出/画布.tsx';
import seg from './段.ts';

const stand: Stand = { at: [0, 0, 0], yaw: -45 };
/** 胳膊照原版那两根棍子往外斜着垂，不弯到身前挡扣子。手的位置写泰坦自己的坐标：+x 左手边、−y 正前方、+z 上 */
const arm = (s: 1 | -1): TitanArm => ({ hand: fromTitan(stand, [s * 20.4, -2.2, 12.8]), palm: turnToScene(stand.yaw, [-s * 0.7, -0.7, 0]), spread: 0.3, curl: 0.3 });
const pose: TitanPose = { left: arm(1), right: arm(-1) };

/** 离得远、镜头长，近似等距投影。再远影子图就不够细了 */
const away = 600, down = rad(30), halfTall = 34;
const aim: V3 = [-1.8, 0, 21.6];
const cam: Cam = { pos: [aim[0], -away * Math.cos(down), aim[2] + away * Math.sin(down)], tgt: aim, lens: (18 * away * seg.height) / (halfTall * seg.width) };

const look: Look = {
  // 底色推过切顶，出来是 255 纯白
  sky: { top: '#ffffff', horizon: '#ffffff', bottom: '#ffffff', spread: 1, strength: 4 },
  // 顶面最亮，正脸次之，侧面在影子里：白身子在白底上靠这三档分出棱
  sun: { dir: [-0.42, -0.36, 1], color: '#fffaf0', strength: 0.42 },
  shade: { up: '#e3ebf8', down: '#cfdaee', strength: 0.62 },
  fog: { color: '#ffffff', strength: 1, near: 5000, far: 9000, max: 0 },
  // 不描边：原版渲染图没有描边，白底上线和身子之间还会漏一圈白缝
  ink: { width: 0, color: '#1a2030', fadeFrom: 0, fadeTo: 1, crease: 0, halo: 0 },
  occlusion: 0.5,
  focus: { dist: away, depth: 500, blur: 0 },
  bloom: { strength: 0, threshold: 9 },
  grade: { exposure: 0.92, contrast: 1, saturation: 1.1, shadowTint: '#ffffff', lightTint: '#ffffff', vignette: 0, aberration: 0, black: 0 },
};

const picture: React.FC = () => (
  <HandCanvas width={seg.width} height={seg.height} cam={cam} look={look} sec={0} clip={{ near: away - 80, far: away + 80 }} shadowFar={away + 60} shadowSplit={90}>
    <SnowTitan at={stand.at} yaw={stand.yaw} pose={pose} />
  </HandCanvas>
);
export default picture;
