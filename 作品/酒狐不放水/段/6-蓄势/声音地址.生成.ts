// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.hit.4";
import sound2 from "asset:音效/block.amethyst_block.hit.5";
import sound3 from "asset:音效/cataclysm.strongswingattack.2";
import sound4 from "asset:音效/efn.parry.4";
import sound5 from "asset:音效/efn.whoosh_heavy_3";
import sound6 from "asset:音效/efn.whoosh_heavy_4";
import sound7 from "asset:音效/entity.firework_rocket.large_blast";
import sound8 from "asset:音效/entity.illusioner.mirror_move.1";
import sound9 from "asset:音效/entity.warden.heartbeat.1";
import sound10 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound11 from "asset:音效/irons_spellbooks.spell.sonic_boom.cast";
import sound12 from "asset:音效/诡厄巫法/goety.wind_blast.1";
import sound13 from "asset:音效/酒狐不放水/ambient.basalt_deltas.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.hit.4": sound1,
    "音效/block.amethyst_block.hit.5": sound2,
    "音效/cataclysm.strongswingattack.2": sound3,
    "音效/efn.parry.4": sound4,
    "音效/efn.whoosh_heavy_3": sound5,
    "音效/efn.whoosh_heavy_4": sound6,
    "音效/entity.firework_rocket.large_blast": sound7,
    "音效/entity.illusioner.mirror_move.1": sound8,
    "音效/entity.warden.heartbeat.1": sound9,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound10,
    "音效/irons_spellbooks.spell.sonic_boom.cast": sound11,
    "音效/诡厄巫法/goety.wind_blast.1": sound12,
    "音效/酒狐不放水/ambient.basalt_deltas.loop": sound13,
  },
  表: soundTable,
};
export default soundUrl;
