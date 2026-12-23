// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.deepslate.fall.2";
import sound2 from "asset:音效/block.deepslate_bricks.break.3";
import sound3 from "asset:音效/block.pointed_dripstone.land.2";
import sound4 from "asset:音效/block.pointed_dripstone.land.3";
import sound5 from "asset:音效/block.tuff.break.2";
import sound6 from "asset:音效/cataclysm.remnant_stomp";
import sound7 from "asset:音效/cataclysm.strongswingattack.1";
import sound8 from "asset:音效/cataclysm.strongswingattack.2";
import sound9 from "asset:音效/cataclysm.sword_stomp";
import sound10 from "asset:音效/efn.parry.1";
import sound11 from "asset:音效/efn.parry.3";
import sound12 from "asset:音效/efn.whoosh_heavy_1";
import sound13 from "asset:音效/efn.whoosh_heavy_2";
import sound14 from "asset:音效/efn.whoosh_heavy_4";
import sound15 from "asset:音效/efn.whoosh_light_2";
import sound16 from "asset:音效/efn.whoosh_light_3";
import sound17 from "asset:音效/efn.whoosh_light_4";
import sound18 from "asset:音效/entity.blaze.burn";
import sound19 from "asset:音效/entity.blaze.shoot";
import sound20 from "asset:音效/entity.player.attack.nodamage.1";
import sound21 from "asset:音效/entity.player.attack.nodamage.2";
import sound22 from "asset:音效/entity.player.attack.nodamage.3";
import sound23 from "asset:音效/entity.player.attack.nodamage.4";
import sound24 from "asset:音效/entity.player.attack.sweep.1";
import sound25 from "asset:音效/entity.player.attack.sweep.2";
import sound26 from "asset:音效/entity.player.attack.sweep.3";
import sound27 from "asset:音效/entity.player.attack.sweep.4";
import sound28 from "asset:音效/entity.player.attack.sweep.6";
import sound29 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound30 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound31 from "asset:音效/epicfight.entity.hit.clash";
import sound32 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound33 from "asset:音效/epicfight.sfx.entity_move";
import sound34 from "asset:音效/item.elytra.flying";
import sound35 from "asset:音效/item.trident.hit.1";
import sound36 from "asset:音效/item.trident.hit.3";
import sound37 from "asset:音效/诡厄巫法/goety.apostle_cast_spell.1";
import sound38 from "asset:音效/诡厄巫法/goety.apostle_teleport.1";
import sound39 from "asset:音效/诡厄巫法/goety.apostle_teleport.2";
import sound40 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.2";
import sound41 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.3";
import sound42 from "asset:音效/诡厄巫法/goety.ice_spike_cast";
import sound43 from "asset:音效/诡厄巫法/goety.ice_spike_hit.1";
import sound44 from "asset:音效/诡厄巫法/goety.prepare_spell.1";
import sound45 from "asset:音效/诡厄巫法/goety.wind.1";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.deepslate.fall.2": sound1,
    "音效/block.deepslate_bricks.break.3": sound2,
    "音效/block.pointed_dripstone.land.2": sound3,
    "音效/block.pointed_dripstone.land.3": sound4,
    "音效/block.tuff.break.2": sound5,
    "音效/cataclysm.remnant_stomp": sound6,
    "音效/cataclysm.strongswingattack.1": sound7,
    "音效/cataclysm.strongswingattack.2": sound8,
    "音效/cataclysm.sword_stomp": sound9,
    "音效/efn.parry.1": sound10,
    "音效/efn.parry.3": sound11,
    "音效/efn.whoosh_heavy_1": sound12,
    "音效/efn.whoosh_heavy_2": sound13,
    "音效/efn.whoosh_heavy_4": sound14,
    "音效/efn.whoosh_light_2": sound15,
    "音效/efn.whoosh_light_3": sound16,
    "音效/efn.whoosh_light_4": sound17,
    "音效/entity.blaze.burn": sound18,
    "音效/entity.blaze.shoot": sound19,
    "音效/entity.player.attack.nodamage.1": sound20,
    "音效/entity.player.attack.nodamage.2": sound21,
    "音效/entity.player.attack.nodamage.3": sound22,
    "音效/entity.player.attack.nodamage.4": sound23,
    "音效/entity.player.attack.sweep.1": sound24,
    "音效/entity.player.attack.sweep.2": sound25,
    "音效/entity.player.attack.sweep.3": sound26,
    "音效/entity.player.attack.sweep.4": sound27,
    "音效/entity.player.attack.sweep.6": sound28,
    "音效/epicfight.entity.hit.blunt.1": sound29,
    "音效/epicfight.entity.hit.blunt.2": sound30,
    "音效/epicfight.entity.hit.clash": sound31,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound32,
    "音效/epicfight.sfx.entity_move": sound33,
    "音效/item.elytra.flying": sound34,
    "音效/item.trident.hit.1": sound35,
    "音效/item.trident.hit.3": sound36,
    "音效/诡厄巫法/goety.apostle_cast_spell.1": sound37,
    "音效/诡厄巫法/goety.apostle_teleport.1": sound38,
    "音效/诡厄巫法/goety.apostle_teleport.2": sound39,
    "音效/诡厄巫法/goety.frost_prepare_spell.2": sound40,
    "音效/诡厄巫法/goety.frost_prepare_spell.3": sound41,
    "音效/诡厄巫法/goety.ice_spike_cast": sound42,
    "音效/诡厄巫法/goety.ice_spike_hit.1": sound43,
    "音效/诡厄巫法/goety.prepare_spell.1": sound44,
    "音效/诡厄巫法/goety.wind.1": sound45,
  },
  表: soundTable,
};
export default soundUrl;
