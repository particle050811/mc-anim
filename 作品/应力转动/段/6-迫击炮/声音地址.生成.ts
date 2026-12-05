// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.cave.13";
import sound1 from "asset:音效/block.amethyst_block.break.2";
import sound2 from "asset:音效/block.amethyst_block.break.4";
import sound3 from "asset:音效/block.amethyst_block.hit.12";
import sound4 from "asset:音效/block.amethyst_block.hit.7";
import sound5 from "asset:音效/block.basalt.break.1";
import sound6 from "asset:音效/block.basalt.break.3";
import sound7 from "asset:音效/block.beacon.deactivate";
import sound8 from "asset:音效/block.deepslate.fall.1";
import sound9 from "asset:音效/block.deepslate.fall.2";
import sound10 from "asset:音效/block.deepslate.fall.3";
import sound11 from "asset:音效/block.deepslate.fall.4";
import sound12 from "asset:音效/block.deepslate.fall.5";
import sound13 from "asset:音效/block.deepslate.fall.6";
import sound14 from "asset:音效/block.deepslate_bricks.break.1";
import sound15 from "asset:音效/block.deepslate_bricks.break.2";
import sound16 from "asset:音效/block.deepslate_bricks.break.3";
import sound17 from "asset:音效/block.deepslate_bricks.break.4";
import sound18 from "asset:音效/block.deepslate_bricks.break.5";
import sound19 from "asset:音效/block.deepslate_bricks.break.6";
import sound20 from "asset:音效/block.deepslate_bricks.step.1";
import sound21 from "asset:音效/block.deepslate_bricks.step.2";
import sound22 from "asset:音效/block.deepslate_bricks.step.3";
import sound23 from "asset:音效/block.deepslate_bricks.step.4";
import sound24 from "asset:音效/block.deepslate_bricks.step.5";
import sound25 from "asset:音效/block.glass.break.2";
import sound26 from "asset:音效/block.gravel.break.1";
import sound27 from "asset:音效/block.gravel.break.2";
import sound28 from "asset:音效/block.gravel.break.3";
import sound29 from "asset:音效/block.gravel.break.4";
import sound30 from "asset:音效/block.pointed_dripstone.land.1";
import sound31 from "asset:音效/block.pointed_dripstone.land.2";
import sound32 from "asset:音效/block.pointed_dripstone.land.3";
import sound33 from "asset:音效/block.pointed_dripstone.land.4";
import sound34 from "asset:音效/block.pointed_dripstone.land.5";
import sound35 from "asset:音效/block.sculk_sensor.clicking.1";
import sound36 from "asset:音效/block.sculk_sensor.clicking.2";
import sound37 from "asset:音效/block.sculk_sensor.clicking.3";
import sound38 from "asset:音效/block.sculk_sensor.clicking.4";
import sound39 from "asset:音效/block.sculk_sensor.clicking.5";
import sound40 from "asset:音效/block.sculk_sensor.clicking.6";
import sound41 from "asset:音效/block.sculk_sensor.clicking_stop.1";
import sound42 from "asset:音效/block.sculk_sensor.clicking_stop.2";
import sound43 from "asset:音效/block.sculk_sensor.clicking_stop.3";
import sound44 from "asset:音效/block.sculk_sensor.clicking_stop.4";
import sound45 from "asset:音效/block.sculk_sensor.clicking_stop.5";
import sound46 from "asset:音效/block.sculk_shrieker.shriek.4";
import sound47 from "asset:音效/block.stone.break.1";
import sound48 from "asset:音效/block.stone.break.2";
import sound49 from "asset:音效/block.stone.break.3";
import sound50 from "asset:音效/block.stone.break.4";
import sound51 from "asset:音效/block.tuff.break.1";
import sound52 from "asset:音效/block.tuff.break.2";
import sound53 from "asset:音效/block.tuff.break.3";
import sound54 from "asset:音效/block.tuff.break.4";
import sound55 from "asset:音效/block.wool.break.2";
import sound56 from "asset:音效/block.wool.break.3";
import sound57 from "asset:音效/block.wool.break.4";
import sound58 from "asset:音效/block.wool.place.1";
import sound59 from "asset:音效/block.wool.place.2";
import sound60 from "asset:音效/block.wool.place.3";
import sound61 from "asset:音效/block.wool.place.4";
import sound62 from "asset:音效/cataclysm.ignis_impact.1";
import sound63 from "asset:音效/cataclysm.ignis_impact.2";
import sound64 from "asset:音效/cataclysm.ignis_impact.3";
import sound65 from "asset:音效/cataclysm.ignis_shield_break.1";
import sound66 from "asset:音效/cataclysm.monstrosityland";
import sound67 from "asset:音效/cataclysm.remnant_stomp";
import sound68 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound69 from "asset:音效/efn.parry.1";
import sound70 from "asset:音效/efn.parry.2";
import sound71 from "asset:音效/efn.parry.3";
import sound72 from "asset:音效/efn.parry.4";
import sound73 from "asset:音效/efn.whoosh_heavy_4";
import sound74 from "asset:音效/efn.whoosh_light_1";
import sound75 from "asset:音效/efn.whoosh_light_3";
import sound76 from "asset:音效/efn.yamato_in";
import sound77 from "asset:音效/entity.arrow.hit.2";
import sound78 from "asset:音效/entity.arrow.hit.3";
import sound79 from "asset:音效/entity.arrow.shoot";
import sound80 from "asset:音效/entity.creeper.hurt.1";
import sound81 from "asset:音效/entity.creeper.hurt.3";
import sound82 from "asset:音效/entity.firework_rocket.large_blast";
import sound83 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound84 from "asset:音效/entity.generic.big_fall";
import sound85 from "asset:音效/entity.generic.explode.1";
import sound86 from "asset:音效/entity.generic.explode.2";
import sound87 from "asset:音效/entity.generic.explode.3";
import sound88 from "asset:音效/entity.generic.explode.4";
import sound89 from "asset:音效/entity.illusioner.prepare_mirror";
import sound90 from "asset:音效/entity.minecart.inside";
import sound91 from "asset:音效/entity.player.attack.knockback.2";
import sound92 from "asset:音效/entity.player.attack.strong.4";
import sound93 from "asset:音效/entity.player.attack.strong.6";
import sound94 from "asset:音效/entity.warden.attack_impact.2";
import sound95 from "asset:音效/entity.warden.heartbeat.2";
import sound96 from "asset:音效/entity.warden.heartbeat.3";
import sound97 from "asset:音效/entity.warden.heartbeat.4";
import sound98 from "asset:音效/entity.warden.nearby_closest.2";
import sound99 from "asset:音效/epicfight.entity.hit.blade.2";
import sound100 from "asset:音效/epicfight.entity.hit.blade.3";
import sound101 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound102 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound103 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound104 from "asset:音效/epicfight.entity.hit.clash";
import sound105 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound106 from "asset:音效/epicfight.sfx.slam_light";
import sound107 from "asset:音效/epicfight.skill.rocket_jump";
import sound108 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1";
import sound109 from "asset:音效/irons_spellbooks.force_impact";
import sound110 from "asset:音效/item.shield.break";
import sound111 from "asset:音效/item.trident.hit.1";
import sound112 from "asset:音效/item.trident.hit.2";
import sound113 from "asset:音效/item.trident.hit.3";
import sound114 from "asset:音效/item.trident.throw.1";
import sound115 from "asset:音效/item.trident.throw.2";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.cave.13": sound0,
    "音效/block.amethyst_block.break.2": sound1,
    "音效/block.amethyst_block.break.4": sound2,
    "音效/block.amethyst_block.hit.12": sound3,
    "音效/block.amethyst_block.hit.7": sound4,
    "音效/block.basalt.break.1": sound5,
    "音效/block.basalt.break.3": sound6,
    "音效/block.beacon.deactivate": sound7,
    "音效/block.deepslate.fall.1": sound8,
    "音效/block.deepslate.fall.2": sound9,
    "音效/block.deepslate.fall.3": sound10,
    "音效/block.deepslate.fall.4": sound11,
    "音效/block.deepslate.fall.5": sound12,
    "音效/block.deepslate.fall.6": sound13,
    "音效/block.deepslate_bricks.break.1": sound14,
    "音效/block.deepslate_bricks.break.2": sound15,
    "音效/block.deepslate_bricks.break.3": sound16,
    "音效/block.deepslate_bricks.break.4": sound17,
    "音效/block.deepslate_bricks.break.5": sound18,
    "音效/block.deepslate_bricks.break.6": sound19,
    "音效/block.deepslate_bricks.step.1": sound20,
    "音效/block.deepslate_bricks.step.2": sound21,
    "音效/block.deepslate_bricks.step.3": sound22,
    "音效/block.deepslate_bricks.step.4": sound23,
    "音效/block.deepslate_bricks.step.5": sound24,
    "音效/block.glass.break.2": sound25,
    "音效/block.gravel.break.1": sound26,
    "音效/block.gravel.break.2": sound27,
    "音效/block.gravel.break.3": sound28,
    "音效/block.gravel.break.4": sound29,
    "音效/block.pointed_dripstone.land.1": sound30,
    "音效/block.pointed_dripstone.land.2": sound31,
    "音效/block.pointed_dripstone.land.3": sound32,
    "音效/block.pointed_dripstone.land.4": sound33,
    "音效/block.pointed_dripstone.land.5": sound34,
    "音效/block.sculk_sensor.clicking.1": sound35,
    "音效/block.sculk_sensor.clicking.2": sound36,
    "音效/block.sculk_sensor.clicking.3": sound37,
    "音效/block.sculk_sensor.clicking.4": sound38,
    "音效/block.sculk_sensor.clicking.5": sound39,
    "音效/block.sculk_sensor.clicking.6": sound40,
    "音效/block.sculk_sensor.clicking_stop.1": sound41,
    "音效/block.sculk_sensor.clicking_stop.2": sound42,
    "音效/block.sculk_sensor.clicking_stop.3": sound43,
    "音效/block.sculk_sensor.clicking_stop.4": sound44,
    "音效/block.sculk_sensor.clicking_stop.5": sound45,
    "音效/block.sculk_shrieker.shriek.4": sound46,
    "音效/block.stone.break.1": sound47,
    "音效/block.stone.break.2": sound48,
    "音效/block.stone.break.3": sound49,
    "音效/block.stone.break.4": sound50,
    "音效/block.tuff.break.1": sound51,
    "音效/block.tuff.break.2": sound52,
    "音效/block.tuff.break.3": sound53,
    "音效/block.tuff.break.4": sound54,
    "音效/block.wool.break.2": sound55,
    "音效/block.wool.break.3": sound56,
    "音效/block.wool.break.4": sound57,
    "音效/block.wool.place.1": sound58,
    "音效/block.wool.place.2": sound59,
    "音效/block.wool.place.3": sound60,
    "音效/block.wool.place.4": sound61,
    "音效/cataclysm.ignis_impact.1": sound62,
    "音效/cataclysm.ignis_impact.2": sound63,
    "音效/cataclysm.ignis_impact.3": sound64,
    "音效/cataclysm.ignis_shield_break.1": sound65,
    "音效/cataclysm.monstrosityland": sound66,
    "音效/cataclysm.remnant_stomp": sound67,
    "音效/cataclysm.remnant_tail_slam_3": sound68,
    "音效/efn.parry.1": sound69,
    "音效/efn.parry.2": sound70,
    "音效/efn.parry.3": sound71,
    "音效/efn.parry.4": sound72,
    "音效/efn.whoosh_heavy_4": sound73,
    "音效/efn.whoosh_light_1": sound74,
    "音效/efn.whoosh_light_3": sound75,
    "音效/efn.yamato_in": sound76,
    "音效/entity.arrow.hit.2": sound77,
    "音效/entity.arrow.hit.3": sound78,
    "音效/entity.arrow.shoot": sound79,
    "音效/entity.creeper.hurt.1": sound80,
    "音效/entity.creeper.hurt.3": sound81,
    "音效/entity.firework_rocket.large_blast": sound82,
    "音效/entity.firework_rocket.large_blast_far": sound83,
    "音效/entity.generic.big_fall": sound84,
    "音效/entity.generic.explode.1": sound85,
    "音效/entity.generic.explode.2": sound86,
    "音效/entity.generic.explode.3": sound87,
    "音效/entity.generic.explode.4": sound88,
    "音效/entity.illusioner.prepare_mirror": sound89,
    "音效/entity.minecart.inside": sound90,
    "音效/entity.player.attack.knockback.2": sound91,
    "音效/entity.player.attack.strong.4": sound92,
    "音效/entity.player.attack.strong.6": sound93,
    "音效/entity.warden.attack_impact.2": sound94,
    "音效/entity.warden.heartbeat.2": sound95,
    "音效/entity.warden.heartbeat.3": sound96,
    "音效/entity.warden.heartbeat.4": sound97,
    "音效/entity.warden.nearby_closest.2": sound98,
    "音效/epicfight.entity.hit.blade.2": sound99,
    "音效/epicfight.entity.hit.blade.3": sound100,
    "音效/epicfight.entity.hit.blunt.1": sound101,
    "音效/epicfight.entity.hit.blunt.2": sound102,
    "音效/epicfight.entity.hit.blunt.3": sound103,
    "音效/epicfight.entity.hit.clash": sound104,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound105,
    "音效/epicfight.sfx.slam_light": sound106,
    "音效/epicfight.skill.rocket_jump": sound107,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1": sound108,
    "音效/irons_spellbooks.force_impact": sound109,
    "音效/item.shield.break": sound110,
    "音效/item.trident.hit.1": sound111,
    "音效/item.trident.hit.2": sound112,
    "音效/item.trident.hit.3": sound113,
    "音效/item.trident.throw.1": sound114,
    "音效/item.trident.throw.2": sound115,
  },
  表: soundTable,
};
export default soundUrl;
