// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.basalt.break.4";
import sound2 from "asset:音效/block.deepslate.fall.2";
import sound3 from "asset:音效/block.deepslate.fall.3";
import sound4 from "asset:音效/block.deepslate.fall.4";
import sound5 from "asset:音效/block.deepslate.fall.5";
import sound6 from "asset:音效/block.deepslate_bricks.break.1";
import sound7 from "asset:音效/block.deepslate_bricks.break.2";
import sound8 from "asset:音效/block.deepslate_bricks.break.3";
import sound9 from "asset:音效/block.deepslate_bricks.break.5";
import sound10 from "asset:音效/block.deepslate_bricks.break.6";
import sound11 from "asset:音效/block.gravel.break.1";
import sound12 from "asset:音效/block.gravel.break.3";
import sound13 from "asset:音效/block.gravel.break.4";
import sound14 from "asset:音效/block.pointed_dripstone.land.1";
import sound15 from "asset:音效/block.pointed_dripstone.land.3";
import sound16 from "asset:音效/block.pointed_dripstone.land.4";
import sound17 from "asset:音效/block.pointed_dripstone.land.5";
import sound18 from "asset:音效/block.stone.break.1";
import sound19 from "asset:音效/block.stone.break.2";
import sound20 from "asset:音效/block.stone.break.3";
import sound21 from "asset:音效/block.tuff.break.2";
import sound22 from "asset:音效/block.tuff.break.4";
import sound23 from "asset:音效/cataclysm.monstrosityland";
import sound24 from "asset:音效/cataclysm.remnant_stomp";
import sound25 from "asset:音效/cataclysm.strongswingattack.1";
import sound26 from "asset:音效/cataclysm.strongswingattack.2";
import sound27 from "asset:音效/cataclysm.sword_stomp";
import sound28 from "asset:音效/efn.parry.1";
import sound29 from "asset:音效/efn.parry.3";
import sound30 from "asset:音效/efn.whoosh_heavy_1";
import sound31 from "asset:音效/efn.whoosh_heavy_3";
import sound32 from "asset:音效/entity.arrow.shoot";
import sound33 from "asset:音效/entity.blaze.burn";
import sound34 from "asset:音效/entity.blaze.shoot";
import sound35 from "asset:音效/entity.drowned.shoot.1";
import sound36 from "asset:音效/entity.generic.big_fall";
import sound37 from "asset:音效/entity.generic.explode.1";
import sound38 from "asset:音效/entity.ghast.shoot";
import sound39 from "asset:音效/entity.player.attack.knockback.3";
import sound40 from "asset:音效/entity.player.attack.strong.2";
import sound41 from "asset:音效/entity.player.attack.strong.3";
import sound42 from "asset:音效/entity.player.attack.strong.5";
import sound43 from "asset:音效/entity.player.attack.strong.6";
import sound44 from "asset:音效/entity.wither.shoot";
import sound45 from "asset:音效/epicfight.entity.hit.blade.2";
import sound46 from "asset:音效/epicfight.entity.hit.blade.3";
import sound47 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound48 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound49 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound50 from "asset:音效/epicfight.entity.hit.clash";
import sound51 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound52 from "asset:音效/epicfight.sfx.entity_move";
import sound53 from "asset:音效/epicfight.sfx.slam_light";
import sound54 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1";
import sound55 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound56 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3";
import sound57 from "asset:音效/item.crossbow.loading_middle.5";
import sound58 from "asset:音效/item.crossbow.loading_middle.7";
import sound59 from "asset:音效/item.elytra.flying";
import sound60 from "asset:音效/item.trident.hit.1";
import sound61 from "asset:音效/item.trident.hit.2";
import sound62 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.1";
import sound63 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.2";
import sound64 from "asset:音效/诡厄巫法/goety.apostle_teleport.1";
import sound65 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.1";
import sound66 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.2";
import sound67 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.3";
import sound68 from "asset:音效/诡厄巫法/goety.ice_spike_cast";
import sound69 from "asset:音效/诡厄巫法/goety.ice_spike_hit.1";
import sound70 from "asset:音效/诡厄巫法/goety.prepare_spell.2";
import sound71 from "asset:音效/诡厄巫法/goety.wind.1";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.basalt.break.4": sound1,
    "音效/block.deepslate.fall.2": sound2,
    "音效/block.deepslate.fall.3": sound3,
    "音效/block.deepslate.fall.4": sound4,
    "音效/block.deepslate.fall.5": sound5,
    "音效/block.deepslate_bricks.break.1": sound6,
    "音效/block.deepslate_bricks.break.2": sound7,
    "音效/block.deepslate_bricks.break.3": sound8,
    "音效/block.deepslate_bricks.break.5": sound9,
    "音效/block.deepslate_bricks.break.6": sound10,
    "音效/block.gravel.break.1": sound11,
    "音效/block.gravel.break.3": sound12,
    "音效/block.gravel.break.4": sound13,
    "音效/block.pointed_dripstone.land.1": sound14,
    "音效/block.pointed_dripstone.land.3": sound15,
    "音效/block.pointed_dripstone.land.4": sound16,
    "音效/block.pointed_dripstone.land.5": sound17,
    "音效/block.stone.break.1": sound18,
    "音效/block.stone.break.2": sound19,
    "音效/block.stone.break.3": sound20,
    "音效/block.tuff.break.2": sound21,
    "音效/block.tuff.break.4": sound22,
    "音效/cataclysm.monstrosityland": sound23,
    "音效/cataclysm.remnant_stomp": sound24,
    "音效/cataclysm.strongswingattack.1": sound25,
    "音效/cataclysm.strongswingattack.2": sound26,
    "音效/cataclysm.sword_stomp": sound27,
    "音效/efn.parry.1": sound28,
    "音效/efn.parry.3": sound29,
    "音效/efn.whoosh_heavy_1": sound30,
    "音效/efn.whoosh_heavy_3": sound31,
    "音效/entity.arrow.shoot": sound32,
    "音效/entity.blaze.burn": sound33,
    "音效/entity.blaze.shoot": sound34,
    "音效/entity.drowned.shoot.1": sound35,
    "音效/entity.generic.big_fall": sound36,
    "音效/entity.generic.explode.1": sound37,
    "音效/entity.ghast.shoot": sound38,
    "音效/entity.player.attack.knockback.3": sound39,
    "音效/entity.player.attack.strong.2": sound40,
    "音效/entity.player.attack.strong.3": sound41,
    "音效/entity.player.attack.strong.5": sound42,
    "音效/entity.player.attack.strong.6": sound43,
    "音效/entity.wither.shoot": sound44,
    "音效/epicfight.entity.hit.blade.2": sound45,
    "音效/epicfight.entity.hit.blade.3": sound46,
    "音效/epicfight.entity.hit.blunt.1": sound47,
    "音效/epicfight.entity.hit.blunt.2": sound48,
    "音效/epicfight.entity.hit.blunt.3": sound49,
    "音效/epicfight.entity.hit.clash": sound50,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound51,
    "音效/epicfight.sfx.entity_move": sound52,
    "音效/epicfight.sfx.slam_light": sound53,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1": sound54,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound55,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3": sound56,
    "音效/item.crossbow.loading_middle.5": sound57,
    "音效/item.crossbow.loading_middle.7": sound58,
    "音效/item.elytra.flying": sound59,
    "音效/item.trident.hit.1": sound60,
    "音效/item.trident.hit.2": sound61,
    "音效/诡厄巫法/goety.apostle_prepare_spell.1": sound62,
    "音效/诡厄巫法/goety.apostle_prepare_spell.2": sound63,
    "音效/诡厄巫法/goety.apostle_teleport.1": sound64,
    "音效/诡厄巫法/goety.frost_prepare_spell.1": sound65,
    "音效/诡厄巫法/goety.frost_prepare_spell.2": sound66,
    "音效/诡厄巫法/goety.frost_prepare_spell.3": sound67,
    "音效/诡厄巫法/goety.ice_spike_cast": sound68,
    "音效/诡厄巫法/goety.ice_spike_hit.1": sound69,
    "音效/诡厄巫法/goety.prepare_spell.2": sound70,
    "音效/诡厄巫法/goety.wind.1": sound71,
  },
  表: soundTable,
};
export default soundUrl;
