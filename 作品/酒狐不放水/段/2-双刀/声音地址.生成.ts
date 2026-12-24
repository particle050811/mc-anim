// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.3";
import sound2 from "asset:音效/block.amethyst_block.break.4";
import sound3 from "asset:音效/block.amethyst_block.hit.1";
import sound4 from "asset:音效/block.basalt.break.1";
import sound5 from "asset:音效/block.basalt.break.2";
import sound6 from "asset:音效/block.basalt.break.3";
import sound7 from "asset:音效/block.basalt.break.4";
import sound8 from "asset:音效/block.beacon.deactivate";
import sound9 from "asset:音效/block.chain.hit.1";
import sound10 from "asset:音效/block.chain.hit.2";
import sound11 from "asset:音效/block.chain.hit.3";
import sound12 from "asset:音效/block.chain.hit.4";
import sound13 from "asset:音效/block.deepslate.break.1";
import sound14 from "asset:音效/block.deepslate.break.2";
import sound15 from "asset:音效/block.deepslate.break.3";
import sound16 from "asset:音效/block.deepslate.break.4";
import sound17 from "asset:音效/block.deepslate.fall.2";
import sound18 from "asset:音效/block.deepslate_bricks.break.1";
import sound19 from "asset:音效/block.deepslate_bricks.break.5";
import sound20 from "asset:音效/block.fire.extinguish";
import sound21 from "asset:音效/block.glass.break.1";
import sound22 from "asset:音效/block.glass.break.2";
import sound23 from "asset:音效/block.glass.break.3";
import sound24 from "asset:音效/block.gravel.break.1";
import sound25 from "asset:音效/block.lever.click";
import sound26 from "asset:音效/block.stone.break.3";
import sound27 from "asset:音效/block.stone.step.1";
import sound28 from "asset:音效/block.stone.step.2";
import sound29 from "asset:音效/block.stone.step.3";
import sound30 from "asset:音效/block.stone.step.4";
import sound31 from "asset:音效/block.stone.step.5";
import sound32 from "asset:音效/block.stone.step.6";
import sound33 from "asset:音效/block.tuff.break.2";
import sound34 from "asset:音效/cataclysm.heavy_smash";
import sound35 from "asset:音效/cataclysm.monstrosityland";
import sound36 from "asset:音效/cataclysm.strongswingattack.1";
import sound37 from "asset:音效/cataclysm.strongswingattack.2";
import sound38 from "asset:音效/efn.dmc5_jc0";
import sound39 from "asset:音效/efn.dmc5_jc1";
import sound40 from "asset:音效/efn.dmc5_jc2";
import sound41 from "asset:音效/efn.whoosh_heavy_1";
import sound42 from "asset:音效/efn.whoosh_heavy_2";
import sound43 from "asset:音效/efn.whoosh_heavy_3";
import sound44 from "asset:音效/efn.whoosh_heavy_4";
import sound45 from "asset:音效/efn.whoosh_light_1";
import sound46 from "asset:音效/efn.whoosh_light_2";
import sound47 from "asset:音效/efn.whoosh_light_3";
import sound48 from "asset:音效/efn.yamato_in";
import sound49 from "asset:音效/entity.dragon_fireball.explode.2";
import sound50 from "asset:音效/entity.generic.big_fall";
import sound51 from "asset:音效/entity.player.attack.nodamage.3";
import sound52 from "asset:音效/entity.player.attack.nodamage.4";
import sound53 from "asset:音效/entity.player.attack.sweep.2";
import sound54 from "asset:音效/entity.player.attack.sweep.3";
import sound55 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound56 from "asset:音效/epicfight.sfx.entity_move";
import sound57 from "asset:音效/epicfight.sfx.slam_light";
import sound58 from "asset:音效/epicfight.skill.rocket_jump";
import sound59 from "asset:音效/irons_spellbooks.spell.gust.cast.3";
import sound60 from "asset:音效/irons_spellbooks.spell.gust.charge";
import sound61 from "asset:音效/item.armor.equip_generic.5";
import sound62 from "asset:音效/item.elytra.flying";
import sound63 from "asset:音效/item.shield.block.2";
import sound64 from "asset:音效/item.trident.hit_ground.1";
import sound65 from "asset:音效/item.trident.hit_ground.3";
import sound66 from "asset:音效/item.trident.throw.2";
import sound67 from "asset:音效/诡厄巫法/goety.apostle_cast_spell.1";
import sound68 from "asset:音效/诡厄巫法/goety.apostle_teleport.1";
import sound69 from "asset:音效/诡厄巫法/goety.corrupt_beam_start.1";
import sound70 from "asset:音效/诡厄巫法/goety.dirt_debris.1";
import sound71 from "asset:音效/诡厄巫法/goety.fire_breath";
import sound72 from "asset:音效/诡厄巫法/goety.fire_breath_start";
import sound73 from "asset:音效/诡厄巫法/goety.fire_projectile_fly.1";
import sound74 from "asset:音效/诡厄巫法/goety.fire_tornado_ambient";
import sound75 from "asset:音效/诡厄巫法/goety.heavy_woosh.1";
import sound76 from "asset:音效/诡厄巫法/goety.hell_blast_impact.1";
import sound77 from "asset:音效/诡厄巫法/goety.rumble.1";
import sound78 from "asset:音效/诡厄巫法/goety.rumble.2";
import sound79 from "asset:音效/诡厄巫法/goety.rumble.3";
import sound80 from "asset:音效/诡厄巫法/goety.shock_cast.1";
import sound81 from "asset:音效/诡厄巫法/goety.soul_eat.2";
import sound82 from "asset:音效/诡厄巫法/goety.soul_explode.1";
import sound83 from "asset:音效/诡厄巫法/goety.updraft_blast.1";
import sound84 from "asset:音效/诡厄巫法/goety.void_prepare_spell.1";
import sound85 from "asset:音效/诡厄巫法/goety.void_rift_open";
import sound86 from "asset:音效/诡厄巫法/goety.wall_disappear";
import sound87 from "asset:音效/诡厄巫法/goety.wall_erupt.1";
import sound88 from "asset:音效/诡厄巫法/goety.wall_spawn.1";
import sound89 from "asset:音效/诡厄巫法/goety.wind_blast.1";
import sound90 from "asset:音效/诡厄巫法/goety.wraith_fire";
import sound91 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.3": sound1,
    "音效/block.amethyst_block.break.4": sound2,
    "音效/block.amethyst_block.hit.1": sound3,
    "音效/block.basalt.break.1": sound4,
    "音效/block.basalt.break.2": sound5,
    "音效/block.basalt.break.3": sound6,
    "音效/block.basalt.break.4": sound7,
    "音效/block.beacon.deactivate": sound8,
    "音效/block.chain.hit.1": sound9,
    "音效/block.chain.hit.2": sound10,
    "音效/block.chain.hit.3": sound11,
    "音效/block.chain.hit.4": sound12,
    "音效/block.deepslate.break.1": sound13,
    "音效/block.deepslate.break.2": sound14,
    "音效/block.deepslate.break.3": sound15,
    "音效/block.deepslate.break.4": sound16,
    "音效/block.deepslate.fall.2": sound17,
    "音效/block.deepslate_bricks.break.1": sound18,
    "音效/block.deepslate_bricks.break.5": sound19,
    "音效/block.fire.extinguish": sound20,
    "音效/block.glass.break.1": sound21,
    "音效/block.glass.break.2": sound22,
    "音效/block.glass.break.3": sound23,
    "音效/block.gravel.break.1": sound24,
    "音效/block.lever.click": sound25,
    "音效/block.stone.break.3": sound26,
    "音效/block.stone.step.1": sound27,
    "音效/block.stone.step.2": sound28,
    "音效/block.stone.step.3": sound29,
    "音效/block.stone.step.4": sound30,
    "音效/block.stone.step.5": sound31,
    "音效/block.stone.step.6": sound32,
    "音效/block.tuff.break.2": sound33,
    "音效/cataclysm.heavy_smash": sound34,
    "音效/cataclysm.monstrosityland": sound35,
    "音效/cataclysm.strongswingattack.1": sound36,
    "音效/cataclysm.strongswingattack.2": sound37,
    "音效/efn.dmc5_jc0": sound38,
    "音效/efn.dmc5_jc1": sound39,
    "音效/efn.dmc5_jc2": sound40,
    "音效/efn.whoosh_heavy_1": sound41,
    "音效/efn.whoosh_heavy_2": sound42,
    "音效/efn.whoosh_heavy_3": sound43,
    "音效/efn.whoosh_heavy_4": sound44,
    "音效/efn.whoosh_light_1": sound45,
    "音效/efn.whoosh_light_2": sound46,
    "音效/efn.whoosh_light_3": sound47,
    "音效/efn.yamato_in": sound48,
    "音效/entity.dragon_fireball.explode.2": sound49,
    "音效/entity.generic.big_fall": sound50,
    "音效/entity.player.attack.nodamage.3": sound51,
    "音效/entity.player.attack.nodamage.4": sound52,
    "音效/entity.player.attack.sweep.2": sound53,
    "音效/entity.player.attack.sweep.3": sound54,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound55,
    "音效/epicfight.sfx.entity_move": sound56,
    "音效/epicfight.sfx.slam_light": sound57,
    "音效/epicfight.skill.rocket_jump": sound58,
    "音效/irons_spellbooks.spell.gust.cast.3": sound59,
    "音效/irons_spellbooks.spell.gust.charge": sound60,
    "音效/item.armor.equip_generic.5": sound61,
    "音效/item.elytra.flying": sound62,
    "音效/item.shield.block.2": sound63,
    "音效/item.trident.hit_ground.1": sound64,
    "音效/item.trident.hit_ground.3": sound65,
    "音效/item.trident.throw.2": sound66,
    "音效/诡厄巫法/goety.apostle_cast_spell.1": sound67,
    "音效/诡厄巫法/goety.apostle_teleport.1": sound68,
    "音效/诡厄巫法/goety.corrupt_beam_start.1": sound69,
    "音效/诡厄巫法/goety.dirt_debris.1": sound70,
    "音效/诡厄巫法/goety.fire_breath": sound71,
    "音效/诡厄巫法/goety.fire_breath_start": sound72,
    "音效/诡厄巫法/goety.fire_projectile_fly.1": sound73,
    "音效/诡厄巫法/goety.fire_tornado_ambient": sound74,
    "音效/诡厄巫法/goety.heavy_woosh.1": sound75,
    "音效/诡厄巫法/goety.hell_blast_impact.1": sound76,
    "音效/诡厄巫法/goety.rumble.1": sound77,
    "音效/诡厄巫法/goety.rumble.2": sound78,
    "音效/诡厄巫法/goety.rumble.3": sound79,
    "音效/诡厄巫法/goety.shock_cast.1": sound80,
    "音效/诡厄巫法/goety.soul_eat.2": sound81,
    "音效/诡厄巫法/goety.soul_explode.1": sound82,
    "音效/诡厄巫法/goety.updraft_blast.1": sound83,
    "音效/诡厄巫法/goety.void_prepare_spell.1": sound84,
    "音效/诡厄巫法/goety.void_rift_open": sound85,
    "音效/诡厄巫法/goety.wall_disappear": sound86,
    "音效/诡厄巫法/goety.wall_erupt.1": sound87,
    "音效/诡厄巫法/goety.wall_spawn.1": sound88,
    "音效/诡厄巫法/goety.wind_blast.1": sound89,
    "音效/诡厄巫法/goety.wraith_fire": sound90,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound91,
  },
  表: soundTable,
};
export default soundUrl;
