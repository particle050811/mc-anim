// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.basalt.break.1";
import sound2 from "asset:音效/block.basalt.break.2";
import sound3 from "asset:音效/block.basalt.break.3";
import sound4 from "asset:音效/block.basalt.break.4";
import sound5 from "asset:音效/block.basalt.break.5";
import sound6 from "asset:音效/block.deepslate.break.1";
import sound7 from "asset:音效/block.deepslate.break.2";
import sound8 from "asset:音效/block.deepslate.break.3";
import sound9 from "asset:音效/block.deepslate.break.4";
import sound10 from "asset:音效/block.deepslate.fall.1";
import sound11 from "asset:音效/block.deepslate.fall.2";
import sound12 from "asset:音效/block.deepslate.fall.3";
import sound13 from "asset:音效/block.deepslate.fall.4";
import sound14 from "asset:音效/block.deepslate.fall.5";
import sound15 from "asset:音效/block.deepslate.fall.6";
import sound16 from "asset:音效/block.deepslate_bricks.break.1";
import sound17 from "asset:音效/block.deepslate_bricks.break.2";
import sound18 from "asset:音效/block.deepslate_bricks.break.6";
import sound19 from "asset:音效/block.glass.break.1";
import sound20 from "asset:音效/block.glass.break.2";
import sound21 from "asset:音效/block.glass.break.3";
import sound22 from "asset:音效/block.gravel.break.1";
import sound23 from "asset:音效/block.gravel.break.2";
import sound24 from "asset:音效/block.gravel.break.3";
import sound25 from "asset:音效/block.gravel.break.4";
import sound26 from "asset:音效/block.lever.click";
import sound27 from "asset:音效/block.pointed_dripstone.land.1";
import sound28 from "asset:音效/block.pointed_dripstone.land.2";
import sound29 from "asset:音效/block.pointed_dripstone.land.3";
import sound30 from "asset:音效/block.pointed_dripstone.land.4";
import sound31 from "asset:音效/block.pointed_dripstone.land.5";
import sound32 from "asset:音效/block.stone.break.2";
import sound33 from "asset:音效/block.stone.step.1";
import sound34 from "asset:音效/block.stone.step.2";
import sound35 from "asset:音效/block.stone.step.3";
import sound36 from "asset:音效/block.stone.step.4";
import sound37 from "asset:音效/block.stone.step.5";
import sound38 from "asset:音效/block.stone.step.6";
import sound39 from "asset:音效/block.tuff.break.1";
import sound40 from "asset:音效/block.tuff.break.2";
import sound41 from "asset:音效/block.tuff.break.4";
import sound42 from "asset:音效/cataclysm.ignis_impact.2";
import sound43 from "asset:音效/cataclysm.monstrosityland";
import sound44 from "asset:音效/cataclysm.remnant_stomp";
import sound45 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound46 from "asset:音效/cataclysm.strongswingattack.1";
import sound47 from "asset:音效/cataclysm.strongswingattack.2";
import sound48 from "asset:音效/cataclysm.sword_stomp";
import sound49 from "asset:音效/efn.dmc5_jc1";
import sound50 from "asset:音效/efn.whoosh_heavy_1";
import sound51 from "asset:音效/efn.whoosh_heavy_2";
import sound52 from "asset:音效/efn.whoosh_heavy_3";
import sound53 from "asset:音效/efn.whoosh_heavy_4";
import sound54 from "asset:音效/efn.whoosh_light_1";
import sound55 from "asset:音效/efn.whoosh_light_2";
import sound56 from "asset:音效/efn.whoosh_light_3";
import sound57 from "asset:音效/efn.whoosh_light_4";
import sound58 from "asset:音效/efn.yamato_in";
import sound59 from "asset:音效/entity.firework_rocket.large_blast";
import sound60 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound61 from "asset:音效/entity.generic.big_fall";
import sound62 from "asset:音效/entity.generic.explode.1";
import sound63 from "asset:音效/entity.generic.explode.2";
import sound64 from "asset:音效/entity.generic.explode.3";
import sound65 from "asset:音效/entity.generic.explode.4";
import sound66 from "asset:音效/entity.lightning_bolt.impact.1";
import sound67 from "asset:音效/entity.player.attack.nodamage.1";
import sound68 from "asset:音效/entity.player.attack.nodamage.2";
import sound69 from "asset:音效/entity.player.attack.nodamage.3";
import sound70 from "asset:音效/entity.player.attack.nodamage.4";
import sound71 from "asset:音效/entity.player.attack.sweep.1";
import sound72 from "asset:音效/entity.player.attack.sweep.2";
import sound73 from "asset:音效/entity.player.attack.sweep.3";
import sound74 from "asset:音效/entity.player.attack.sweep.4";
import sound75 from "asset:音效/entity.player.attack.sweep.5";
import sound76 from "asset:音效/entity.player.attack.sweep.6";
import sound77 from "asset:音效/entity.player.attack.sweep.7";
import sound78 from "asset:音效/entity.player.hurt_on_fire.1";
import sound79 from "asset:音效/entity.player.hurt_on_fire.3";
import sound80 from "asset:音效/entity.wither.shoot";
import sound81 from "asset:音效/epicfight.sfx.entity_move";
import sound82 from "asset:音效/epicfight.sfx.slam_light";
import sound83 from "asset:音效/epicfight.skill.rocket_jump";
import sound84 from "asset:音效/irons_spellbooks.spell.gust.charge";
import sound85 from "asset:音效/item.elytra.flying";
import sound86 from "asset:音效/诡厄巫法/goety.apostle_cast_spell.1";
import sound87 from "asset:音效/诡厄巫法/goety.apostle_teleport.1";
import sound88 from "asset:音效/诡厄巫法/goety.apostle_teleport.2";
import sound89 from "asset:音效/诡厄巫法/goety.cast_spell.1";
import sound90 from "asset:音效/诡厄巫法/goety.cast_spell.2";
import sound91 from "asset:音效/诡厄巫法/goety.cast_spell.4";
import sound92 from "asset:音效/诡厄巫法/goety.dirt_debris.1";
import sound93 from "asset:音效/诡厄巫法/goety.fire_breath_start";
import sound94 from "asset:音效/诡厄巫法/goety.fire_projectile_fly.1";
import sound95 from "asset:音效/诡厄巫法/goety.hell_blast_impact.1";
import sound96 from "asset:音效/诡厄巫法/goety.prepare_spell.1";
import sound97 from "asset:音效/诡厄巫法/goety.prepare_spell.2";
import sound98 from "asset:音效/诡厄巫法/goety.rumble.1";
import sound99 from "asset:音效/诡厄巫法/goety.rumble.2";
import sound100 from "asset:音效/诡厄巫法/goety.rumble.3";
import sound101 from "asset:音效/诡厄巫法/goety.soul_explode.1";
import sound102 from "asset:音效/诡厄巫法/goety.thunder_strike_fast.1";
import sound103 from "asset:音效/诡厄巫法/goety.thunderbolt.1";
import sound104 from "asset:音效/诡厄巫法/goety.updraft_blast.1";
import sound105 from "asset:音效/诡厄巫法/goety.wall_erupt.1";
import sound106 from "asset:音效/诡厄巫法/goety.wind.1";
import sound107 from "asset:音效/诡厄巫法/goety.wind.2";
import sound108 from "asset:音效/诡厄巫法/goety.wind.3";
import sound109 from "asset:音效/诡厄巫法/goety.wind_blast.1";
import sound110 from "asset:音效/诡厄巫法/goety.wraith_fire";
import sound111 from "asset:音效/诡厄巫法/goety.zap.1";
import sound112 from "asset:音效/诡厄巫法/goety.zap.2";
import sound113 from "asset:音效/诡厄巫法/goety.zap.3";
import sound114 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.basalt.break.1": sound1,
    "音效/block.basalt.break.2": sound2,
    "音效/block.basalt.break.3": sound3,
    "音效/block.basalt.break.4": sound4,
    "音效/block.basalt.break.5": sound5,
    "音效/block.deepslate.break.1": sound6,
    "音效/block.deepslate.break.2": sound7,
    "音效/block.deepslate.break.3": sound8,
    "音效/block.deepslate.break.4": sound9,
    "音效/block.deepslate.fall.1": sound10,
    "音效/block.deepslate.fall.2": sound11,
    "音效/block.deepslate.fall.3": sound12,
    "音效/block.deepslate.fall.4": sound13,
    "音效/block.deepslate.fall.5": sound14,
    "音效/block.deepslate.fall.6": sound15,
    "音效/block.deepslate_bricks.break.1": sound16,
    "音效/block.deepslate_bricks.break.2": sound17,
    "音效/block.deepslate_bricks.break.6": sound18,
    "音效/block.glass.break.1": sound19,
    "音效/block.glass.break.2": sound20,
    "音效/block.glass.break.3": sound21,
    "音效/block.gravel.break.1": sound22,
    "音效/block.gravel.break.2": sound23,
    "音效/block.gravel.break.3": sound24,
    "音效/block.gravel.break.4": sound25,
    "音效/block.lever.click": sound26,
    "音效/block.pointed_dripstone.land.1": sound27,
    "音效/block.pointed_dripstone.land.2": sound28,
    "音效/block.pointed_dripstone.land.3": sound29,
    "音效/block.pointed_dripstone.land.4": sound30,
    "音效/block.pointed_dripstone.land.5": sound31,
    "音效/block.stone.break.2": sound32,
    "音效/block.stone.step.1": sound33,
    "音效/block.stone.step.2": sound34,
    "音效/block.stone.step.3": sound35,
    "音效/block.stone.step.4": sound36,
    "音效/block.stone.step.5": sound37,
    "音效/block.stone.step.6": sound38,
    "音效/block.tuff.break.1": sound39,
    "音效/block.tuff.break.2": sound40,
    "音效/block.tuff.break.4": sound41,
    "音效/cataclysm.ignis_impact.2": sound42,
    "音效/cataclysm.monstrosityland": sound43,
    "音效/cataclysm.remnant_stomp": sound44,
    "音效/cataclysm.remnant_tail_slam_3": sound45,
    "音效/cataclysm.strongswingattack.1": sound46,
    "音效/cataclysm.strongswingattack.2": sound47,
    "音效/cataclysm.sword_stomp": sound48,
    "音效/efn.dmc5_jc1": sound49,
    "音效/efn.whoosh_heavy_1": sound50,
    "音效/efn.whoosh_heavy_2": sound51,
    "音效/efn.whoosh_heavy_3": sound52,
    "音效/efn.whoosh_heavy_4": sound53,
    "音效/efn.whoosh_light_1": sound54,
    "音效/efn.whoosh_light_2": sound55,
    "音效/efn.whoosh_light_3": sound56,
    "音效/efn.whoosh_light_4": sound57,
    "音效/efn.yamato_in": sound58,
    "音效/entity.firework_rocket.large_blast": sound59,
    "音效/entity.firework_rocket.large_blast_far": sound60,
    "音效/entity.generic.big_fall": sound61,
    "音效/entity.generic.explode.1": sound62,
    "音效/entity.generic.explode.2": sound63,
    "音效/entity.generic.explode.3": sound64,
    "音效/entity.generic.explode.4": sound65,
    "音效/entity.lightning_bolt.impact.1": sound66,
    "音效/entity.player.attack.nodamage.1": sound67,
    "音效/entity.player.attack.nodamage.2": sound68,
    "音效/entity.player.attack.nodamage.3": sound69,
    "音效/entity.player.attack.nodamage.4": sound70,
    "音效/entity.player.attack.sweep.1": sound71,
    "音效/entity.player.attack.sweep.2": sound72,
    "音效/entity.player.attack.sweep.3": sound73,
    "音效/entity.player.attack.sweep.4": sound74,
    "音效/entity.player.attack.sweep.5": sound75,
    "音效/entity.player.attack.sweep.6": sound76,
    "音效/entity.player.attack.sweep.7": sound77,
    "音效/entity.player.hurt_on_fire.1": sound78,
    "音效/entity.player.hurt_on_fire.3": sound79,
    "音效/entity.wither.shoot": sound80,
    "音效/epicfight.sfx.entity_move": sound81,
    "音效/epicfight.sfx.slam_light": sound82,
    "音效/epicfight.skill.rocket_jump": sound83,
    "音效/irons_spellbooks.spell.gust.charge": sound84,
    "音效/item.elytra.flying": sound85,
    "音效/诡厄巫法/goety.apostle_cast_spell.1": sound86,
    "音效/诡厄巫法/goety.apostle_teleport.1": sound87,
    "音效/诡厄巫法/goety.apostle_teleport.2": sound88,
    "音效/诡厄巫法/goety.cast_spell.1": sound89,
    "音效/诡厄巫法/goety.cast_spell.2": sound90,
    "音效/诡厄巫法/goety.cast_spell.4": sound91,
    "音效/诡厄巫法/goety.dirt_debris.1": sound92,
    "音效/诡厄巫法/goety.fire_breath_start": sound93,
    "音效/诡厄巫法/goety.fire_projectile_fly.1": sound94,
    "音效/诡厄巫法/goety.hell_blast_impact.1": sound95,
    "音效/诡厄巫法/goety.prepare_spell.1": sound96,
    "音效/诡厄巫法/goety.prepare_spell.2": sound97,
    "音效/诡厄巫法/goety.rumble.1": sound98,
    "音效/诡厄巫法/goety.rumble.2": sound99,
    "音效/诡厄巫法/goety.rumble.3": sound100,
    "音效/诡厄巫法/goety.soul_explode.1": sound101,
    "音效/诡厄巫法/goety.thunder_strike_fast.1": sound102,
    "音效/诡厄巫法/goety.thunderbolt.1": sound103,
    "音效/诡厄巫法/goety.updraft_blast.1": sound104,
    "音效/诡厄巫法/goety.wall_erupt.1": sound105,
    "音效/诡厄巫法/goety.wind.1": sound106,
    "音效/诡厄巫法/goety.wind.2": sound107,
    "音效/诡厄巫法/goety.wind.3": sound108,
    "音效/诡厄巫法/goety.wind_blast.1": sound109,
    "音效/诡厄巫法/goety.wraith_fire": sound110,
    "音效/诡厄巫法/goety.zap.1": sound111,
    "音效/诡厄巫法/goety.zap.2": sound112,
    "音效/诡厄巫法/goety.zap.3": sound113,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound114,
  },
  表: soundTable,
};
export default soundUrl;
