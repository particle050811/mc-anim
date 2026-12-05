// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.basalt.break.4";
import sound1 from "asset:音效/block.deepslate.fall.1";
import sound2 from "asset:音效/block.deepslate.fall.2";
import sound3 from "asset:音效/block.deepslate.fall.3";
import sound4 from "asset:音效/block.deepslate.fall.4";
import sound5 from "asset:音效/block.deepslate.fall.5";
import sound6 from "asset:音效/block.deepslate.fall.6";
import sound7 from "asset:音效/block.deepslate_bricks.break.1";
import sound8 from "asset:音效/block.deepslate_bricks.break.2";
import sound9 from "asset:音效/block.deepslate_bricks.break.3";
import sound10 from "asset:音效/block.deepslate_bricks.break.4";
import sound11 from "asset:音效/block.deepslate_bricks.break.5";
import sound12 from "asset:音效/block.deepslate_bricks.break.6";
import sound13 from "asset:音效/block.deepslate_bricks.step.1";
import sound14 from "asset:音效/block.deepslate_bricks.step.2";
import sound15 from "asset:音效/block.deepslate_bricks.step.3";
import sound16 from "asset:音效/block.deepslate_bricks.step.4";
import sound17 from "asset:音效/block.deepslate_bricks.step.5";
import sound18 from "asset:音效/block.gravel.break.2";
import sound19 from "asset:音效/block.gravel.break.3";
import sound20 from "asset:音效/block.gravel.break.4";
import sound21 from "asset:音效/block.grindstone.use.2";
import sound22 from "asset:音效/block.pointed_dripstone.land.1";
import sound23 from "asset:音效/block.pointed_dripstone.land.2";
import sound24 from "asset:音效/block.pointed_dripstone.land.3";
import sound25 from "asset:音效/block.pointed_dripstone.land.4";
import sound26 from "asset:音效/block.pointed_dripstone.land.5";
import sound27 from "asset:音效/block.sculk_sensor.clicking.1";
import sound28 from "asset:音效/block.sculk_sensor.clicking.2";
import sound29 from "asset:音效/block.sculk_sensor.clicking.4";
import sound30 from "asset:音效/block.sculk_sensor.clicking.5";
import sound31 from "asset:音效/block.sculk_sensor.clicking.6";
import sound32 from "asset:音效/block.sculk_sensor.clicking_stop.1";
import sound33 from "asset:音效/block.sculk_sensor.clicking_stop.2";
import sound34 from "asset:音效/block.sculk_sensor.clicking_stop.4";
import sound35 from "asset:音效/block.sculk_sensor.clicking_stop.5";
import sound36 from "asset:音效/block.sculk_shrieker.shriek.2";
import sound37 from "asset:音效/block.stone.break.1";
import sound38 from "asset:音效/block.stone.break.2";
import sound39 from "asset:音效/block.stone.break.3";
import sound40 from "asset:音效/block.tuff.break.1";
import sound41 from "asset:音效/block.tuff.break.3";
import sound42 from "asset:音效/block.tuff.break.4";
import sound43 from "asset:音效/block.wool.break.1";
import sound44 from "asset:音效/block.wool.break.2";
import sound45 from "asset:音效/block.wool.break.3";
import sound46 from "asset:音效/block.wool.place.1";
import sound47 from "asset:音效/block.wool.place.2";
import sound48 from "asset:音效/block.wool.place.3";
import sound49 from "asset:音效/block.wool.place.4";
import sound50 from "asset:音效/cataclysm.heavy_smash";
import sound51 from "asset:音效/cataclysm.ignis_impact.1";
import sound52 from "asset:音效/cataclysm.ignis_impact.2";
import sound53 from "asset:音效/cataclysm.monstrosityland";
import sound54 from "asset:音效/cataclysm.remnant_shockwave";
import sound55 from "asset:音效/cataclysm.remnant_stomp";
import sound56 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound57 from "asset:音效/efn.whoosh_heavy_2";
import sound58 from "asset:音效/efn.whoosh_heavy_3";
import sound59 from "asset:音效/efn.whoosh_heavy_4";
import sound60 from "asset:音效/efn.whoosh_light_1";
import sound61 from "asset:音效/efn.whoosh_light_2";
import sound62 from "asset:音效/efn.whoosh_light_3";
import sound63 from "asset:音效/efn.whoosh_light_4";
import sound64 from "asset:音效/efn.yamato_in";
import sound65 from "asset:音效/entity.blaze.shoot";
import sound66 from "asset:音效/entity.creeper.hurt.2";
import sound67 from "asset:音效/entity.evoker.cast_spell.1";
import sound68 from "asset:音效/entity.firework_rocket.large_blast";
import sound69 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound70 from "asset:音效/entity.generic.big_fall";
import sound71 from "asset:音效/entity.generic.explode.1";
import sound72 from "asset:音效/entity.generic.explode.2";
import sound73 from "asset:音效/entity.generic.explode.3";
import sound74 from "asset:音效/entity.generic.explode.4";
import sound75 from "asset:音效/entity.player.attack.knockback.1";
import sound76 from "asset:音效/entity.player.attack.knockback.3";
import sound77 from "asset:音效/entity.player.attack.knockback.4";
import sound78 from "asset:音效/entity.player.attack.strong.1";
import sound79 from "asset:音效/entity.player.attack.strong.4";
import sound80 from "asset:音效/entity.player.attack.strong.6";
import sound81 from "asset:音效/entity.vex.death.1";
import sound82 from "asset:音效/entity.vex.death.2";
import sound83 from "asset:音效/epicfight.entity.hit.blade.1";
import sound84 from "asset:音效/epicfight.entity.hit.blade.2";
import sound85 from "asset:音效/epicfight.entity.hit.blade.3";
import sound86 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound87 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound88 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound89 from "asset:音效/epicfight.sfx.slam_light";
import sound90 from "asset:音效/epicfight.skill.rocket_jump";
import sound91 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1";
import sound92 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound93 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3";
import sound94 from "asset:音效/item.elytra.flying";
import sound95 from "asset:音效/item.trident.throw.1";
import sound96 from "asset:音效/item.trident.throw.2";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.basalt.break.4": sound0,
    "音效/block.deepslate.fall.1": sound1,
    "音效/block.deepslate.fall.2": sound2,
    "音效/block.deepslate.fall.3": sound3,
    "音效/block.deepslate.fall.4": sound4,
    "音效/block.deepslate.fall.5": sound5,
    "音效/block.deepslate.fall.6": sound6,
    "音效/block.deepslate_bricks.break.1": sound7,
    "音效/block.deepslate_bricks.break.2": sound8,
    "音效/block.deepslate_bricks.break.3": sound9,
    "音效/block.deepslate_bricks.break.4": sound10,
    "音效/block.deepslate_bricks.break.5": sound11,
    "音效/block.deepslate_bricks.break.6": sound12,
    "音效/block.deepslate_bricks.step.1": sound13,
    "音效/block.deepslate_bricks.step.2": sound14,
    "音效/block.deepslate_bricks.step.3": sound15,
    "音效/block.deepslate_bricks.step.4": sound16,
    "音效/block.deepslate_bricks.step.5": sound17,
    "音效/block.gravel.break.2": sound18,
    "音效/block.gravel.break.3": sound19,
    "音效/block.gravel.break.4": sound20,
    "音效/block.grindstone.use.2": sound21,
    "音效/block.pointed_dripstone.land.1": sound22,
    "音效/block.pointed_dripstone.land.2": sound23,
    "音效/block.pointed_dripstone.land.3": sound24,
    "音效/block.pointed_dripstone.land.4": sound25,
    "音效/block.pointed_dripstone.land.5": sound26,
    "音效/block.sculk_sensor.clicking.1": sound27,
    "音效/block.sculk_sensor.clicking.2": sound28,
    "音效/block.sculk_sensor.clicking.4": sound29,
    "音效/block.sculk_sensor.clicking.5": sound30,
    "音效/block.sculk_sensor.clicking.6": sound31,
    "音效/block.sculk_sensor.clicking_stop.1": sound32,
    "音效/block.sculk_sensor.clicking_stop.2": sound33,
    "音效/block.sculk_sensor.clicking_stop.4": sound34,
    "音效/block.sculk_sensor.clicking_stop.5": sound35,
    "音效/block.sculk_shrieker.shriek.2": sound36,
    "音效/block.stone.break.1": sound37,
    "音效/block.stone.break.2": sound38,
    "音效/block.stone.break.3": sound39,
    "音效/block.tuff.break.1": sound40,
    "音效/block.tuff.break.3": sound41,
    "音效/block.tuff.break.4": sound42,
    "音效/block.wool.break.1": sound43,
    "音效/block.wool.break.2": sound44,
    "音效/block.wool.break.3": sound45,
    "音效/block.wool.place.1": sound46,
    "音效/block.wool.place.2": sound47,
    "音效/block.wool.place.3": sound48,
    "音效/block.wool.place.4": sound49,
    "音效/cataclysm.heavy_smash": sound50,
    "音效/cataclysm.ignis_impact.1": sound51,
    "音效/cataclysm.ignis_impact.2": sound52,
    "音效/cataclysm.monstrosityland": sound53,
    "音效/cataclysm.remnant_shockwave": sound54,
    "音效/cataclysm.remnant_stomp": sound55,
    "音效/cataclysm.remnant_tail_slam_3": sound56,
    "音效/efn.whoosh_heavy_2": sound57,
    "音效/efn.whoosh_heavy_3": sound58,
    "音效/efn.whoosh_heavy_4": sound59,
    "音效/efn.whoosh_light_1": sound60,
    "音效/efn.whoosh_light_2": sound61,
    "音效/efn.whoosh_light_3": sound62,
    "音效/efn.whoosh_light_4": sound63,
    "音效/efn.yamato_in": sound64,
    "音效/entity.blaze.shoot": sound65,
    "音效/entity.creeper.hurt.2": sound66,
    "音效/entity.evoker.cast_spell.1": sound67,
    "音效/entity.firework_rocket.large_blast": sound68,
    "音效/entity.firework_rocket.large_blast_far": sound69,
    "音效/entity.generic.big_fall": sound70,
    "音效/entity.generic.explode.1": sound71,
    "音效/entity.generic.explode.2": sound72,
    "音效/entity.generic.explode.3": sound73,
    "音效/entity.generic.explode.4": sound74,
    "音效/entity.player.attack.knockback.1": sound75,
    "音效/entity.player.attack.knockback.3": sound76,
    "音效/entity.player.attack.knockback.4": sound77,
    "音效/entity.player.attack.strong.1": sound78,
    "音效/entity.player.attack.strong.4": sound79,
    "音效/entity.player.attack.strong.6": sound80,
    "音效/entity.vex.death.1": sound81,
    "音效/entity.vex.death.2": sound82,
    "音效/epicfight.entity.hit.blade.1": sound83,
    "音效/epicfight.entity.hit.blade.2": sound84,
    "音效/epicfight.entity.hit.blade.3": sound85,
    "音效/epicfight.entity.hit.blunt.1": sound86,
    "音效/epicfight.entity.hit.blunt.2": sound87,
    "音效/epicfight.entity.hit.blunt.3": sound88,
    "音效/epicfight.sfx.slam_light": sound89,
    "音效/epicfight.skill.rocket_jump": sound90,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1": sound91,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound92,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3": sound93,
    "音效/item.elytra.flying": sound94,
    "音效/item.trident.throw.1": sound95,
    "音效/item.trident.throw.2": sound96,
  },
  表: soundTable,
};
export default soundUrl;
