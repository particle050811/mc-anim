// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE";
import sound1 from "asset:音效/block.powder_snow.break.6";
import sound2 from "asset:音效/block.wood.break.2";
import sound3 from "asset:音效/cataclysm.heavy_smash";
import sound4 from "asset:音效/cataclysm.remnant_stomp";
import sound5 from "asset:音效/efn.whoosh_heavy_1";
import sound6 from "asset:音效/efn.whoosh_heavy_2";
import sound7 from "asset:音效/efn.whoosh_heavy_3";
import sound8 from "asset:音效/efn.whoosh_heavy_4";
import sound9 from "asset:音效/item.elytra.flying";
import sound10 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.hit.2";
import sound11 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.hit.4";
import sound12 from "asset:音效/雪傀儡泰坦/block.glass.break.1";
import sound13 from "asset:音效/雪傀儡泰坦/block.glass.break.2";
import sound14 from "asset:音效/雪傀儡泰坦/block.glass.break.3";
import sound15 from "asset:音效/雪傀儡泰坦/block.snow.break.3";
import sound16 from "asset:音效/雪傀儡泰坦/entity.generic.explode.2";
import sound17 from "asset:音效/雪傀儡泰坦/entity.generic.explode.3";
import sound18 from "asset:音效/雪傀儡泰坦/entity.generic.explode.4";
import sound19 from "asset:音效/雪傀儡泰坦/entity.lightning_bolt.thunder.1";
import sound20 from "asset:音效/雪傀儡泰坦/entity.lightning_bolt.thunder.2";
import sound21 from "asset:音效/雪傀儡泰坦/entity.warden.roar.3";
import sound22 from "asset:音效/雪傀儡泰坦/entity.warden.sonic_boom.2";
import sound23 from "asset:音效/雪傀儡泰坦/entity.wither.spawn";
import sound24 from "asset:音效/雪傀儡泰坦/item.totem.use";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE": sound0,
    "音效/block.powder_snow.break.6": sound1,
    "音效/block.wood.break.2": sound2,
    "音效/cataclysm.heavy_smash": sound3,
    "音效/cataclysm.remnant_stomp": sound4,
    "音效/efn.whoosh_heavy_1": sound5,
    "音效/efn.whoosh_heavy_2": sound6,
    "音效/efn.whoosh_heavy_3": sound7,
    "音效/efn.whoosh_heavy_4": sound8,
    "音效/item.elytra.flying": sound9,
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.2": sound10,
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.4": sound11,
    "音效/雪傀儡泰坦/block.glass.break.1": sound12,
    "音效/雪傀儡泰坦/block.glass.break.2": sound13,
    "音效/雪傀儡泰坦/block.glass.break.3": sound14,
    "音效/雪傀儡泰坦/block.snow.break.3": sound15,
    "音效/雪傀儡泰坦/entity.generic.explode.2": sound16,
    "音效/雪傀儡泰坦/entity.generic.explode.3": sound17,
    "音效/雪傀儡泰坦/entity.generic.explode.4": sound18,
    "音效/雪傀儡泰坦/entity.lightning_bolt.thunder.1": sound19,
    "音效/雪傀儡泰坦/entity.lightning_bolt.thunder.2": sound20,
    "音效/雪傀儡泰坦/entity.warden.roar.3": sound21,
    "音效/雪傀儡泰坦/entity.warden.sonic_boom.2": sound22,
    "音效/雪傀儡泰坦/entity.wither.spawn": sound23,
    "音效/雪傀儡泰坦/item.totem.use": sound24,
  },
  表: soundTable,
};
export default soundUrl;
