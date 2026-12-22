// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE";
import sound1 from "asset:配乐/雪傀儡泰坦决战血肉-远去尾声";
import sound2 from "asset:音效/block.powder_snow.break.3";
import sound3 from "asset:音效/block.powder_snow.break.5";
import sound4 from "asset:音效/block.wood.hit.5";
import sound5 from "asset:音效/cataclysm.heavy_smash";
import sound6 from "asset:音效/cataclysm.remnant_shockwave";
import sound7 from "asset:音效/cataclysm.remnant_stomp";
import sound8 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound9 from "asset:音效/efn.whoosh_heavy_2";
import sound10 from "asset:音效/item.elytra.flying";
import sound11 from "asset:音效/雪傀儡泰坦/block.glass.break.2";
import sound12 from "asset:音效/雪傀儡泰坦/block.snow.break.4";
import sound13 from "asset:音效/雪傀儡泰坦/entity.generic.explode.4";
import sound14 from "asset:音效/雪傀儡泰坦/entity.lightning_bolt.thunder.2";
import sound15 from "asset:音效/雪傀儡泰坦/entity.lightning_bolt.thunder.3";
import sound16 from "asset:音效/雪傀儡泰坦/entity.warden.roar.5";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE": sound0,
    "配乐/雪傀儡泰坦决战血肉-远去尾声": sound1,
    "音效/block.powder_snow.break.3": sound2,
    "音效/block.powder_snow.break.5": sound3,
    "音效/block.wood.hit.5": sound4,
    "音效/cataclysm.heavy_smash": sound5,
    "音效/cataclysm.remnant_shockwave": sound6,
    "音效/cataclysm.remnant_stomp": sound7,
    "音效/cataclysm.remnant_tail_slam_3": sound8,
    "音效/efn.whoosh_heavy_2": sound9,
    "音效/item.elytra.flying": sound10,
    "音效/雪傀儡泰坦/block.glass.break.2": sound11,
    "音效/雪傀儡泰坦/block.snow.break.4": sound12,
    "音效/雪傀儡泰坦/entity.generic.explode.4": sound13,
    "音效/雪傀儡泰坦/entity.lightning_bolt.thunder.2": sound14,
    "音效/雪傀儡泰坦/entity.lightning_bolt.thunder.3": sound15,
    "音效/雪傀儡泰坦/entity.warden.roar.5": sound16,
  },
  表: soundTable,
};
export default soundUrl;
