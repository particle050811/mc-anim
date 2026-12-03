// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.cave.4";
import sound1 from "asset:音效/block.basalt.break.1";
import sound2 from "asset:音效/block.basalt.break.3";
import sound3 from "asset:音效/block.deepslate.fall.1";
import sound4 from "asset:音效/block.deepslate.fall.2";
import sound5 from "asset:音效/block.deepslate.fall.3";
import sound6 from "asset:音效/block.deepslate.fall.4";
import sound7 from "asset:音效/block.deepslate.fall.5";
import sound8 from "asset:音效/block.deepslate.fall.6";
import sound9 from "asset:音效/block.deepslate_bricks.break.2";
import sound10 from "asset:音效/block.deepslate_bricks.break.3";
import sound11 from "asset:音效/block.deepslate_bricks.break.4";
import sound12 from "asset:音效/block.deepslate_bricks.break.5";
import sound13 from "asset:音效/block.deepslate_bricks.break.6";
import sound14 from "asset:音效/block.deepslate_bricks.step.1";
import sound15 from "asset:音效/block.deepslate_bricks.step.2";
import sound16 from "asset:音效/block.deepslate_bricks.step.3";
import sound17 from "asset:音效/block.deepslate_bricks.step.4";
import sound18 from "asset:音效/block.deepslate_bricks.step.5";
import sound19 from "asset:音效/block.gravel.break.1";
import sound20 from "asset:音效/block.gravel.break.2";
import sound21 from "asset:音效/block.gravel.break.3";
import sound22 from "asset:音效/block.gravel.break.4";
import sound23 from "asset:音效/block.pointed_dripstone.land.1";
import sound24 from "asset:音效/block.pointed_dripstone.land.2";
import sound25 from "asset:音效/block.pointed_dripstone.land.3";
import sound26 from "asset:音效/block.pointed_dripstone.land.4";
import sound27 from "asset:音效/block.pointed_dripstone.land.5";
import sound28 from "asset:音效/block.sculk_sensor.clicking.1";
import sound29 from "asset:音效/block.sculk_sensor.clicking.2";
import sound30 from "asset:音效/block.sculk_sensor.clicking.3";
import sound31 from "asset:音效/block.sculk_sensor.clicking.4";
import sound32 from "asset:音效/block.sculk_sensor.clicking.5";
import sound33 from "asset:音效/block.sculk_sensor.clicking.6";
import sound34 from "asset:音效/block.sculk_sensor.clicking_stop.1";
import sound35 from "asset:音效/block.sculk_sensor.clicking_stop.2";
import sound36 from "asset:音效/block.sculk_sensor.clicking_stop.3";
import sound37 from "asset:音效/block.sculk_sensor.clicking_stop.4";
import sound38 from "asset:音效/block.sculk_sensor.clicking_stop.5";
import sound39 from "asset:音效/block.sculk_shrieker.shriek.1";
import sound40 from "asset:音效/block.stone.break.1";
import sound41 from "asset:音效/block.stone.break.2";
import sound42 from "asset:音效/block.stone.break.3";
import sound43 from "asset:音效/block.stone.break.4";
import sound44 from "asset:音效/block.tuff.break.1";
import sound45 from "asset:音效/block.tuff.break.2";
import sound46 from "asset:音效/block.tuff.break.3";
import sound47 from "asset:音效/block.tuff.break.4";
import sound48 from "asset:音效/block.wool.break.1";
import sound49 from "asset:音效/block.wool.break.2";
import sound50 from "asset:音效/block.wool.break.4";
import sound51 from "asset:音效/block.wool.place.1";
import sound52 from "asset:音效/block.wool.place.2";
import sound53 from "asset:音效/block.wool.place.3";
import sound54 from "asset:音效/block.wool.place.4";
import sound55 from "asset:音效/cataclysm.ignis_impact.1";
import sound56 from "asset:音效/cataclysm.ignis_impact.2";
import sound57 from "asset:音效/cataclysm.monstrosityland";
import sound58 from "asset:音效/cataclysm.remnant_stomp";
import sound59 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound60 from "asset:音效/efn.parry.1";
import sound61 from "asset:音效/efn.parry.2";
import sound62 from "asset:音效/efn.parry.3";
import sound63 from "asset:音效/efn.parry.4";
import sound64 from "asset:音效/efn.whoosh_heavy_4";
import sound65 from "asset:音效/efn.whoosh_light_1";
import sound66 from "asset:音效/efn.whoosh_light_4";
import sound67 from "asset:音效/entity.arrow.hit.3";
import sound68 from "asset:音效/entity.arrow.hit.4";
import sound69 from "asset:音效/entity.arrow.shoot";
import sound70 from "asset:音效/entity.creeper.hurt.1";
import sound71 from "asset:音效/entity.firework_rocket.large_blast";
import sound72 from "asset:音效/entity.generic.big_fall";
import sound73 from "asset:音效/entity.generic.explode.1";
import sound74 from "asset:音效/entity.generic.explode.2";
import sound75 from "asset:音效/entity.generic.explode.3";
import sound76 from "asset:音效/entity.generic.explode.4";
import sound77 from "asset:音效/entity.illusioner.prepare_mirror";
import sound78 from "asset:音效/entity.warden.nearby_closest.1";
import sound79 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound80 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound81 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound82 from "asset:音效/epicfight.entity.hit.clash";
import sound83 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound84 from "asset:音效/epicfight.sfx.slam_light";
import sound85 from "asset:音效/epicfight.skill.rocket_jump";
import sound86 from "asset:音效/item.elytra.flying";
import sound87 from "asset:音效/item.trident.hit.1";
import sound88 from "asset:音效/item.trident.hit.2";
import sound89 from "asset:音效/item.trident.hit.3";
import sound90 from "asset:音效/item.trident.throw.1";
import sound91 from "asset:音效/item.trident.throw.2";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.cave.4": sound0,
    "音效/block.basalt.break.1": sound1,
    "音效/block.basalt.break.3": sound2,
    "音效/block.deepslate.fall.1": sound3,
    "音效/block.deepslate.fall.2": sound4,
    "音效/block.deepslate.fall.3": sound5,
    "音效/block.deepslate.fall.4": sound6,
    "音效/block.deepslate.fall.5": sound7,
    "音效/block.deepslate.fall.6": sound8,
    "音效/block.deepslate_bricks.break.2": sound9,
    "音效/block.deepslate_bricks.break.3": sound10,
    "音效/block.deepslate_bricks.break.4": sound11,
    "音效/block.deepslate_bricks.break.5": sound12,
    "音效/block.deepslate_bricks.break.6": sound13,
    "音效/block.deepslate_bricks.step.1": sound14,
    "音效/block.deepslate_bricks.step.2": sound15,
    "音效/block.deepslate_bricks.step.3": sound16,
    "音效/block.deepslate_bricks.step.4": sound17,
    "音效/block.deepslate_bricks.step.5": sound18,
    "音效/block.gravel.break.1": sound19,
    "音效/block.gravel.break.2": sound20,
    "音效/block.gravel.break.3": sound21,
    "音效/block.gravel.break.4": sound22,
    "音效/block.pointed_dripstone.land.1": sound23,
    "音效/block.pointed_dripstone.land.2": sound24,
    "音效/block.pointed_dripstone.land.3": sound25,
    "音效/block.pointed_dripstone.land.4": sound26,
    "音效/block.pointed_dripstone.land.5": sound27,
    "音效/block.sculk_sensor.clicking.1": sound28,
    "音效/block.sculk_sensor.clicking.2": sound29,
    "音效/block.sculk_sensor.clicking.3": sound30,
    "音效/block.sculk_sensor.clicking.4": sound31,
    "音效/block.sculk_sensor.clicking.5": sound32,
    "音效/block.sculk_sensor.clicking.6": sound33,
    "音效/block.sculk_sensor.clicking_stop.1": sound34,
    "音效/block.sculk_sensor.clicking_stop.2": sound35,
    "音效/block.sculk_sensor.clicking_stop.3": sound36,
    "音效/block.sculk_sensor.clicking_stop.4": sound37,
    "音效/block.sculk_sensor.clicking_stop.5": sound38,
    "音效/block.sculk_shrieker.shriek.1": sound39,
    "音效/block.stone.break.1": sound40,
    "音效/block.stone.break.2": sound41,
    "音效/block.stone.break.3": sound42,
    "音效/block.stone.break.4": sound43,
    "音效/block.tuff.break.1": sound44,
    "音效/block.tuff.break.2": sound45,
    "音效/block.tuff.break.3": sound46,
    "音效/block.tuff.break.4": sound47,
    "音效/block.wool.break.1": sound48,
    "音效/block.wool.break.2": sound49,
    "音效/block.wool.break.4": sound50,
    "音效/block.wool.place.1": sound51,
    "音效/block.wool.place.2": sound52,
    "音效/block.wool.place.3": sound53,
    "音效/block.wool.place.4": sound54,
    "音效/cataclysm.ignis_impact.1": sound55,
    "音效/cataclysm.ignis_impact.2": sound56,
    "音效/cataclysm.monstrosityland": sound57,
    "音效/cataclysm.remnant_stomp": sound58,
    "音效/cataclysm.remnant_tail_slam_3": sound59,
    "音效/efn.parry.1": sound60,
    "音效/efn.parry.2": sound61,
    "音效/efn.parry.3": sound62,
    "音效/efn.parry.4": sound63,
    "音效/efn.whoosh_heavy_4": sound64,
    "音效/efn.whoosh_light_1": sound65,
    "音效/efn.whoosh_light_4": sound66,
    "音效/entity.arrow.hit.3": sound67,
    "音效/entity.arrow.hit.4": sound68,
    "音效/entity.arrow.shoot": sound69,
    "音效/entity.creeper.hurt.1": sound70,
    "音效/entity.firework_rocket.large_blast": sound71,
    "音效/entity.generic.big_fall": sound72,
    "音效/entity.generic.explode.1": sound73,
    "音效/entity.generic.explode.2": sound74,
    "音效/entity.generic.explode.3": sound75,
    "音效/entity.generic.explode.4": sound76,
    "音效/entity.illusioner.prepare_mirror": sound77,
    "音效/entity.warden.nearby_closest.1": sound78,
    "音效/epicfight.entity.hit.blunt.1": sound79,
    "音效/epicfight.entity.hit.blunt.2": sound80,
    "音效/epicfight.entity.hit.blunt.3": sound81,
    "音效/epicfight.entity.hit.clash": sound82,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound83,
    "音效/epicfight.sfx.slam_light": sound84,
    "音效/epicfight.skill.rocket_jump": sound85,
    "音效/item.elytra.flying": sound86,
    "音效/item.trident.hit.1": sound87,
    "音效/item.trident.hit.2": sound88,
    "音效/item.trident.hit.3": sound89,
    "音效/item.trident.throw.1": sound90,
    "音效/item.trident.throw.2": sound91,
  },
  表: soundTable,
};
export default soundUrl;
