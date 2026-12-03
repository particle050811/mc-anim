// 核对-人物动作的碰撞体检表（anim verify collide 读，渲染代码不引）：照视图表逐帧把场上的人摆成方盒（同 借刀/碰撞体检.ts 的 figureActor），查身子插没插进方块。
// 黄叛、刘心忠在这个核对段里画成弯膝（画面.tsx 的 jointed），腿按大腿小腿两节算；对比视图里 rigid 的照整根算（整根腿一屈膝就插进地，对比得出来）。
// 脚底悬空、陷地不查：疾跑的 ground 是 0、loc 不是脚底；撑地那只脚钉在地上由 疾跑.ts 自己保证，脚插进地由穿模查。视图里另摆的墙、靶子不在方块里，不查。
// 视图里的 z 是离地面的高，同 画面.tsx 往下挪 FLOOR_Z。
import type { CollisionProfile } from '@engine/anim/碰撞体检.ts';
import { cityCellToGame, cityCovered, cityShapes } from '../../篇/古城寻卷/古城戏台/古城碰撞.ts';
import { figureActor } from '../../篇/古城寻卷/借刀/碰撞体检.ts';
import { FLOOR_Z } from './场地.ts';
import { timeline } from './视图.ts';

const FPS = 60;
const world = cityShapes();
const frames = Math.ceil(timeline.totalSec * FPS);
const profile: CollisionProfile = {
  name: '核对-人物动作',
  fps: FPS,
  aspect: 16 / 9,
  segments: [
    {
      key: '核对-人物动作',
      sec: frames / FPS,
      frames,
      sample: (n) => {
        const { v, τ } = timeline.at(n / FPS);
        const down = (p: readonly number[]): [number, number, number] => [p[0]!, p[1]!, p[2]! + FLOOR_Z];
        const actors = v.actors(τ).map((a) => figureActor(a.who, { ...a.pose, loc: down(a.pose.loc) }, false, { shins: a.who === '李樱' || !a.rigid }));
        const cam = v.cam(τ);
        return { frame: n, shot: v.name, cam: { ...cam, pos: down(cam.pos), tgt: down(cam.tgt) }, world, actors, covered: cityCovered };
      },
    },
  ],
  cellToGame: cityCellToGame,
  notes: ['人：头、身子、两腿照骨架按这一刻的姿势摆（三人都分大腿小腿，对比视图里 rigid 的黄叛、刘心忠整根），手臂不算；侧倾不算', '没查：脚底悬空陷地（疾跑的 loc 不是脚底）、视图里另摆的墙和靶子、刀、箭'],
};
export default profile;
