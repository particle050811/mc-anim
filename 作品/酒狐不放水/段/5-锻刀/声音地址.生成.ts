// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.3";
import sound2 from "asset:音效/block.amethyst_block.hit.5";
import sound3 from "asset:音效/block.anvil.land";
import sound4 from "asset:音效/block.metal.hit.1";
import sound5 from "asset:音效/block.metal.hit.2";
import sound6 from "asset:音效/block.metal.hit.3";
import sound7 from "asset:音效/block.metal.hit.4";
import sound8 from "asset:音效/create.mechanical_press_activation";
import sound9 from "asset:音效/efn.whoosh_light_3";
import sound10 from "asset:音效/entity.firework_rocket.large_blast";
import sound11 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound12 from "asset:音效/entity.player.levelup";
import sound13 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1";
import sound14 from "asset:音效/酒狐不放水/ambient.basalt_deltas.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.3": sound1,
    "音效/block.amethyst_block.hit.5": sound2,
    "音效/block.anvil.land": sound3,
    "音效/block.metal.hit.1": sound4,
    "音效/block.metal.hit.2": sound5,
    "音效/block.metal.hit.3": sound6,
    "音效/block.metal.hit.4": sound7,
    "音效/create.mechanical_press_activation": sound8,
    "音效/efn.whoosh_light_3": sound9,
    "音效/entity.firework_rocket.large_blast": sound10,
    "音效/entity.firework_rocket.large_blast_far": sound11,
    "音效/entity.player.levelup": sound12,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1": sound13,
    "音效/酒狐不放水/ambient.basalt_deltas.loop": sound14,
  },
  表: soundTable,
};
export default soundUrl;
