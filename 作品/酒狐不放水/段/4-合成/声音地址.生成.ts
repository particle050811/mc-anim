// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.lava.ambient";
import sound2 from "asset:音效/block.lever.click";
import sound3 from "asset:音效/entity.blaze.burn";
import sound4 from "asset:音效/entity.blaze.shoot";
import sound5 from "asset:音效/entity.drowned.shoot.1";
import sound6 from "asset:音效/entity.generic.explode.1";
import sound7 from "asset:音效/entity.ghast.shoot";
import sound8 from "asset:音效/entity.warden.heartbeat.4";
import sound9 from "asset:音效/item.trident.hit.1";
import sound10 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.1";
import sound11 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.2";
import sound12 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.2";
import sound13 from "asset:音效/诡厄巫法/goety.ice_spike_cast";
import sound14 from "asset:音效/诡厄巫法/goety.ice_spike_hit.1";
import sound15 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";
import sound16 from "asset:音效/酒狐不放水/ambient.soul_sand_valley.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.lava.ambient": sound1,
    "音效/block.lever.click": sound2,
    "音效/entity.blaze.burn": sound3,
    "音效/entity.blaze.shoot": sound4,
    "音效/entity.drowned.shoot.1": sound5,
    "音效/entity.generic.explode.1": sound6,
    "音效/entity.ghast.shoot": sound7,
    "音效/entity.warden.heartbeat.4": sound8,
    "音效/item.trident.hit.1": sound9,
    "音效/诡厄巫法/goety.apostle_prepare_spell.1": sound10,
    "音效/诡厄巫法/goety.apostle_prepare_spell.2": sound11,
    "音效/诡厄巫法/goety.frost_prepare_spell.2": sound12,
    "音效/诡厄巫法/goety.ice_spike_cast": sound13,
    "音效/诡厄巫法/goety.ice_spike_hit.1": sound14,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound15,
    "音效/酒狐不放水/ambient.soul_sand_valley.loop": sound16,
  },
  表: soundTable,
};
export default soundUrl;
