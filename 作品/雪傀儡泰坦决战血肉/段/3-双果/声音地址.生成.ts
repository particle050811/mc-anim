// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE";
import sound1 from "asset:音效/block.amethyst_block.hit.1";
import sound2 from "asset:音效/block.amethyst_block.hit.3";
import sound3 from "asset:音效/block.growing_plant.crop";
import sound4 from "asset:音效/block.powder_snow.break.1";
import sound5 from "asset:音效/block.powder_snow.break.2";
import sound6 from "asset:音效/efn.whoosh_light_2";
import sound7 from "asset:音效/entity.warden.heartbeat.1";
import sound8 from "asset:音效/item.elytra.flying";
import sound9 from "asset:音效/雪傀儡泰坦/block.glass.break.1";
import sound10 from "asset:音效/雪傀儡泰坦/block.glass.break.2";
import sound11 from "asset:音效/雪傀儡泰坦/block.glass.break.3";
import sound12 from "asset:音效/雪傀儡泰坦/block.snow.break.1";
import sound13 from "asset:音效/雪傀儡泰坦/entity.generic.eat.1";
import sound14 from "asset:音效/雪傀儡泰坦/entity.generic.eat.2";
import sound15 from "asset:音效/雪傀儡泰坦/entity.generic.explode.1";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE": sound0,
    "音效/block.amethyst_block.hit.1": sound1,
    "音效/block.amethyst_block.hit.3": sound2,
    "音效/block.growing_plant.crop": sound3,
    "音效/block.powder_snow.break.1": sound4,
    "音效/block.powder_snow.break.2": sound5,
    "音效/efn.whoosh_light_2": sound6,
    "音效/entity.warden.heartbeat.1": sound7,
    "音效/item.elytra.flying": sound8,
    "音效/雪傀儡泰坦/block.glass.break.1": sound9,
    "音效/雪傀儡泰坦/block.glass.break.2": sound10,
    "音效/雪傀儡泰坦/block.glass.break.3": sound11,
    "音效/雪傀儡泰坦/block.snow.break.1": sound12,
    "音效/雪傀儡泰坦/entity.generic.eat.1": sound13,
    "音效/雪傀儡泰坦/entity.generic.eat.2": sound14,
    "音效/雪傀儡泰坦/entity.generic.explode.1": sound15,
  },
  表: soundTable,
};
export default soundUrl;
