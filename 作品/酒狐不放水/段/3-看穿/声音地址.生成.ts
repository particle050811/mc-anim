// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.anvil.land";
import sound2 from "asset:音效/block.chain.hit.2";
import sound3 from "asset:音效/block.chain.hit.5";
import sound4 from "asset:音效/block.deepslate.break.2";
import sound5 from "asset:音效/block.gravel.hit.1";
import sound6 from "asset:音效/block.gravel.hit.2";
import sound7 from "asset:音效/block.gravel.hit.3";
import sound8 from "asset:音效/block.gravel.hit.4";
import sound9 from "asset:音效/block.lava.ambient";
import sound10 from "asset:音效/block.metal.hit.3";
import sound11 from "asset:音效/block.portal.trigger";
import sound12 from "asset:音效/entity.blaze.burn";
import sound13 from "asset:音效/entity.blaze.shoot";
import sound14 from "asset:音效/entity.experience_orb.pickup";
import sound15 from "asset:音效/entity.ghast.shoot";
import sound16 from "asset:音效/entity.warden.heartbeat.1";
import sound17 from "asset:音效/entity.warden.heartbeat.2";
import sound18 from "asset:音效/entity.warden.heartbeat.3";
import sound19 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.1";
import sound20 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";
import sound21 from "asset:音效/酒狐不放水/ambient.soul_sand_valley.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.anvil.land": sound1,
    "音效/block.chain.hit.2": sound2,
    "音效/block.chain.hit.5": sound3,
    "音效/block.deepslate.break.2": sound4,
    "音效/block.gravel.hit.1": sound5,
    "音效/block.gravel.hit.2": sound6,
    "音效/block.gravel.hit.3": sound7,
    "音效/block.gravel.hit.4": sound8,
    "音效/block.lava.ambient": sound9,
    "音效/block.metal.hit.3": sound10,
    "音效/block.portal.trigger": sound11,
    "音效/entity.blaze.burn": sound12,
    "音效/entity.blaze.shoot": sound13,
    "音效/entity.experience_orb.pickup": sound14,
    "音效/entity.ghast.shoot": sound15,
    "音效/entity.warden.heartbeat.1": sound16,
    "音效/entity.warden.heartbeat.2": sound17,
    "音效/entity.warden.heartbeat.3": sound18,
    "音效/诡厄巫法/goety.apostle_prepare_spell.1": sound19,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound20,
    "音效/酒狐不放水/ambient.soul_sand_valley.loop": sound21,
  },
  表: soundTable,
};
export default soundUrl;
