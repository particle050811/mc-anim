// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.chain.hit.2";
import sound2 from "asset:音效/block.chain.hit.5";
import sound3 from "asset:音效/block.deepslate.fall.6";
import sound4 from "asset:音效/block.gravel.break.2";
import sound5 from "asset:音效/block.lava.ambient";
import sound6 from "asset:音效/block.pointed_dripstone.land.2";
import sound7 from "asset:音效/block.portal.trigger";
import sound8 from "asset:音效/block.stone.step.5";
import sound9 from "asset:音效/block.tuff.break.3";
import sound10 from "asset:音效/cataclysm.remnant_stomp";
import sound11 from "asset:音效/entity.blaze.burn";
import sound12 from "asset:音效/entity.blaze.shoot";
import sound13 from "asset:音效/entity.experience_orb.pickup";
import sound14 from "asset:音效/entity.firework_rocket.large_blast";
import sound15 from "asset:音效/entity.generic.explode.3";
import sound16 from "asset:音效/entity.generic.explode.4";
import sound17 from "asset:音效/entity.ghast.shoot";
import sound18 from "asset:音效/entity.lightning_bolt.impact.1";
import sound19 from "asset:音效/entity.player.attack.nodamage.2";
import sound20 from "asset:音效/entity.warden.heartbeat.1";
import sound21 from "asset:音效/entity.warden.heartbeat.2";
import sound22 from "asset:音效/entity.warden.heartbeat.3";
import sound23 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.2";
import sound24 from "asset:音效/诡厄巫法/goety.fire_breath_start";
import sound25 from "asset:音效/诡厄巫法/goety.thunderbolt.1";
import sound26 from "asset:音效/诡厄巫法/goety.updraft_blast.1";
import sound27 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";
import sound28 from "asset:音效/酒狐不放水/ambient.soul_sand_valley.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.chain.hit.2": sound1,
    "音效/block.chain.hit.5": sound2,
    "音效/block.deepslate.fall.6": sound3,
    "音效/block.gravel.break.2": sound4,
    "音效/block.lava.ambient": sound5,
    "音效/block.pointed_dripstone.land.2": sound6,
    "音效/block.portal.trigger": sound7,
    "音效/block.stone.step.5": sound8,
    "音效/block.tuff.break.3": sound9,
    "音效/cataclysm.remnant_stomp": sound10,
    "音效/entity.blaze.burn": sound11,
    "音效/entity.blaze.shoot": sound12,
    "音效/entity.experience_orb.pickup": sound13,
    "音效/entity.firework_rocket.large_blast": sound14,
    "音效/entity.generic.explode.3": sound15,
    "音效/entity.generic.explode.4": sound16,
    "音效/entity.ghast.shoot": sound17,
    "音效/entity.lightning_bolt.impact.1": sound18,
    "音效/entity.player.attack.nodamage.2": sound19,
    "音效/entity.warden.heartbeat.1": sound20,
    "音效/entity.warden.heartbeat.2": sound21,
    "音效/entity.warden.heartbeat.3": sound22,
    "音效/诡厄巫法/goety.apostle_prepare_spell.2": sound23,
    "音效/诡厄巫法/goety.fire_breath_start": sound24,
    "音效/诡厄巫法/goety.thunderbolt.1": sound25,
    "音效/诡厄巫法/goety.updraft_blast.1": sound26,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound27,
    "音效/酒狐不放水/ambient.soul_sand_valley.loop": sound28,
  },
  表: soundTable,
};
export default soundUrl;
