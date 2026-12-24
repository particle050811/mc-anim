// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.2";
import sound2 from "asset:音效/block.amethyst_block.hit.1";
import sound3 from "asset:音效/block.amethyst_block.hit.10";
import sound4 from "asset:音效/block.amethyst_block.hit.3";
import sound5 from "asset:音效/block.amethyst_block.hit.5";
import sound6 from "asset:音效/block.amethyst_block.hit.8";
import sound7 from "asset:音效/block.amethyst_block.hit.9";
import sound8 from "asset:音效/block.deepslate.break.1";
import sound9 from "asset:音效/block.deepslate.break.3";
import sound10 from "asset:音效/block.glass.break.1";
import sound11 from "asset:音效/block.glass.break.2";
import sound12 from "asset:音效/block.glass.break.3";
import sound13 from "asset:音效/block.lava.ambient";
import sound14 from "asset:音效/block.respawn_anchor.deplete.1";
import sound15 from "asset:音效/cataclysm.strongswingattack.2";
import sound16 from "asset:音效/efn.whoosh_heavy_4";
import sound17 from "asset:音效/entity.item.break";
import sound18 from "asset:音效/entity.lightning_bolt.thunder.3";
import sound19 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound20 from "asset:音效/诡厄巫法/goety.soul_explode.1";
import sound21 from "asset:音效/诡厄巫法/goety.thunder_strike_fast.1";
import sound22 from "asset:音效/诡厄巫法/goety.void_rift_open";
import sound23 from "asset:音效/酒狐不放水/ambient.basalt_deltas.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.2": sound1,
    "音效/block.amethyst_block.hit.1": sound2,
    "音效/block.amethyst_block.hit.10": sound3,
    "音效/block.amethyst_block.hit.3": sound4,
    "音效/block.amethyst_block.hit.5": sound5,
    "音效/block.amethyst_block.hit.8": sound6,
    "音效/block.amethyst_block.hit.9": sound7,
    "音效/block.deepslate.break.1": sound8,
    "音效/block.deepslate.break.3": sound9,
    "音效/block.glass.break.1": sound10,
    "音效/block.glass.break.2": sound11,
    "音效/block.glass.break.3": sound12,
    "音效/block.lava.ambient": sound13,
    "音效/block.respawn_anchor.deplete.1": sound14,
    "音效/cataclysm.strongswingattack.2": sound15,
    "音效/efn.whoosh_heavy_4": sound16,
    "音效/entity.item.break": sound17,
    "音效/entity.lightning_bolt.thunder.3": sound18,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound19,
    "音效/诡厄巫法/goety.soul_explode.1": sound20,
    "音效/诡厄巫法/goety.thunder_strike_fast.1": sound21,
    "音效/诡厄巫法/goety.void_rift_open": sound22,
    "音效/酒狐不放水/ambient.basalt_deltas.loop": sound23,
  },
  表: soundTable,
};
export default soundUrl;
