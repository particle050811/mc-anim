// 打过以后地上留下的东西：烧焦、结霜、刀划过、花瓣被扫开一片。基岩本来就打不坏（只有世界斩劈得开），所以只留痕迹，不挖坑。画在 地痕.tsx。纯类型。
import type { V3 } from '@engine/core/坐标.ts';

export type GroundMark = {
  /** 几时留下的（场里的秒）、在哪 */
  sec: number;
  at: V3;
  /** scorch 焦痕带余火、frost 冰霜、slash 刀痕（发光慢慢暗下去）、sweep 花瓣被扫开 */
  kind: 'scorch' | 'frost' | 'slash' | 'sweep';
  /** 半径；刀痕是长度（格） */
  size: number;
  /** 刀痕往哪边、扫开往哪边 */
  dir?: V3;
  /** 留多久（秒），不给就一直在 */
  hold?: number;
  seed?: number;
};
