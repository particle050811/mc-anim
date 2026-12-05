// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.cave.4";
import sound1 from "asset:音效/block.basalt.break.1";
import sound2 from "asset:音效/block.basalt.break.5";
import sound3 from "asset:音效/block.deepslate.fall.1";
import sound4 from "asset:音效/block.deepslate.fall.2";
import sound5 from "asset:音效/block.deepslate.fall.3";
import sound6 from "asset:音效/block.deepslate.fall.4";
import sound7 from "asset:音效/block.deepslate.fall.6";
import sound8 from "asset:音效/block.deepslate_bricks.break.1";
import sound9 from "asset:音效/block.deepslate_bricks.break.4";
import sound10 from "asset:音效/block.deepslate_bricks.break.5";
import sound11 from "asset:音效/block.deepslate_bricks.break.6";
import sound12 from "asset:音效/block.deepslate_bricks.step.1";
import sound13 from "asset:音效/block.deepslate_bricks.step.2";
import sound14 from "asset:音效/block.deepslate_bricks.step.3";
import sound15 from "asset:音效/block.deepslate_bricks.step.4";
import sound16 from "asset:音效/block.deepslate_bricks.step.5";
import sound17 from "asset:音效/block.gravel.break.1";
import sound18 from "asset:音效/block.gravel.break.2";
import sound19 from "asset:音效/block.grindstone.use.1";
import sound20 from "asset:音效/block.grindstone.use.3";
import sound21 from "asset:音效/block.pointed_dripstone.land.1";
import sound22 from "asset:音效/block.pointed_dripstone.land.2";
import sound23 from "asset:音效/block.pointed_dripstone.land.3";
import sound24 from "asset:音效/block.pointed_dripstone.land.4";
import sound25 from "asset:音效/block.pointed_dripstone.land.5";
import sound26 from "asset:音效/block.sculk_sensor.clicking.1";
import sound27 from "asset:音效/block.sculk_sensor.clicking.2";
import sound28 from "asset:音效/block.sculk_sensor.clicking.4";
import sound29 from "asset:音效/block.sculk_sensor.clicking.5";
import sound30 from "asset:音效/block.sculk_sensor.clicking.6";
import sound31 from "asset:音效/block.sculk_sensor.clicking_stop.1";
import sound32 from "asset:音效/block.sculk_sensor.clicking_stop.2";
import sound33 from "asset:音效/block.sculk_sensor.clicking_stop.3";
import sound34 from "asset:音效/block.sculk_sensor.clicking_stop.4";
import sound35 from "asset:音效/block.sculk_sensor.clicking_stop.5";
import sound36 from "asset:音效/block.sculk_shrieker.shriek.1";
import sound37 from "asset:音效/block.sculk_shrieker.shriek.4";
import sound38 from "asset:音效/block.stone.break.1";
import sound39 from "asset:音效/block.stone.break.2";
import sound40 from "asset:音效/block.stone.break.4";
import sound41 from "asset:音效/block.stone.hit.3";
import sound42 from "asset:音效/block.tuff.break.2";
import sound43 from "asset:音效/block.tuff.break.3";
import sound44 from "asset:音效/block.tuff.break.4";
import sound45 from "asset:音效/cataclysm.ignis_impact.2";
import sound46 from "asset:音效/cataclysm.ignis_impact.3";
import sound47 from "asset:音效/cataclysm.monstrosityland";
import sound48 from "asset:音效/cataclysm.remnant_stomp";
import sound49 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound50 from "asset:音效/efn.parry.1";
import sound51 from "asset:音效/efn.whoosh_heavy_1";
import sound52 from "asset:音效/efn.whoosh_heavy_2";
import sound53 from "asset:音效/efn.whoosh_heavy_3";
import sound54 from "asset:音效/efn.whoosh_light_1";
import sound55 from "asset:音效/efn.whoosh_light_2";
import sound56 from "asset:音效/efn.whoosh_light_3";
import sound57 from "asset:音效/efn.yamato_in";
import sound58 from "asset:音效/entity.arrow.shoot";
import sound59 from "asset:音效/entity.creeper.hurt.2";
import sound60 from "asset:音效/entity.firework_rocket.large_blast";
import sound61 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound62 from "asset:音效/entity.generic.big_fall";
import sound63 from "asset:音效/entity.generic.explode.1";
import sound64 from "asset:音效/entity.generic.explode.2";
import sound65 from "asset:音效/entity.generic.explode.3";
import sound66 from "asset:音效/entity.minecart.inside";
import sound67 from "asset:音效/entity.warden.nearby_close.3";
import sound68 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound69 from "asset:音效/epicfight.entity.hit.clash";
import sound70 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound71 from "asset:音效/epicfight.sfx.slam_light";
import sound72 from "asset:音效/epicfight.skill.rocket_jump";
import sound73 from "asset:音效/item.elytra.flying";
import sound74 from "asset:音效/item.trident.hit.3";
import sound75 from "asset:音效/item.trident.throw.1";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.cave.4": sound0,
    "音效/block.basalt.break.1": sound1,
    "音效/block.basalt.break.5": sound2,
    "音效/block.deepslate.fall.1": sound3,
    "音效/block.deepslate.fall.2": sound4,
    "音效/block.deepslate.fall.3": sound5,
    "音效/block.deepslate.fall.4": sound6,
    "音效/block.deepslate.fall.6": sound7,
    "音效/block.deepslate_bricks.break.1": sound8,
    "音效/block.deepslate_bricks.break.4": sound9,
    "音效/block.deepslate_bricks.break.5": sound10,
    "音效/block.deepslate_bricks.break.6": sound11,
    "音效/block.deepslate_bricks.step.1": sound12,
    "音效/block.deepslate_bricks.step.2": sound13,
    "音效/block.deepslate_bricks.step.3": sound14,
    "音效/block.deepslate_bricks.step.4": sound15,
    "音效/block.deepslate_bricks.step.5": sound16,
    "音效/block.gravel.break.1": sound17,
    "音效/block.gravel.break.2": sound18,
    "音效/block.grindstone.use.1": sound19,
    "音效/block.grindstone.use.3": sound20,
    "音效/block.pointed_dripstone.land.1": sound21,
    "音效/block.pointed_dripstone.land.2": sound22,
    "音效/block.pointed_dripstone.land.3": sound23,
    "音效/block.pointed_dripstone.land.4": sound24,
    "音效/block.pointed_dripstone.land.5": sound25,
    "音效/block.sculk_sensor.clicking.1": sound26,
    "音效/block.sculk_sensor.clicking.2": sound27,
    "音效/block.sculk_sensor.clicking.4": sound28,
    "音效/block.sculk_sensor.clicking.5": sound29,
    "音效/block.sculk_sensor.clicking.6": sound30,
    "音效/block.sculk_sensor.clicking_stop.1": sound31,
    "音效/block.sculk_sensor.clicking_stop.2": sound32,
    "音效/block.sculk_sensor.clicking_stop.3": sound33,
    "音效/block.sculk_sensor.clicking_stop.4": sound34,
    "音效/block.sculk_sensor.clicking_stop.5": sound35,
    "音效/block.sculk_shrieker.shriek.1": sound36,
    "音效/block.sculk_shrieker.shriek.4": sound37,
    "音效/block.stone.break.1": sound38,
    "音效/block.stone.break.2": sound39,
    "音效/block.stone.break.4": sound40,
    "音效/block.stone.hit.3": sound41,
    "音效/block.tuff.break.2": sound42,
    "音效/block.tuff.break.3": sound43,
    "音效/block.tuff.break.4": sound44,
    "音效/cataclysm.ignis_impact.2": sound45,
    "音效/cataclysm.ignis_impact.3": sound46,
    "音效/cataclysm.monstrosityland": sound47,
    "音效/cataclysm.remnant_stomp": sound48,
    "音效/cataclysm.remnant_tail_slam_3": sound49,
    "音效/efn.parry.1": sound50,
    "音效/efn.whoosh_heavy_1": sound51,
    "音效/efn.whoosh_heavy_2": sound52,
    "音效/efn.whoosh_heavy_3": sound53,
    "音效/efn.whoosh_light_1": sound54,
    "音效/efn.whoosh_light_2": sound55,
    "音效/efn.whoosh_light_3": sound56,
    "音效/efn.yamato_in": sound57,
    "音效/entity.arrow.shoot": sound58,
    "音效/entity.creeper.hurt.2": sound59,
    "音效/entity.firework_rocket.large_blast": sound60,
    "音效/entity.firework_rocket.large_blast_far": sound61,
    "音效/entity.generic.big_fall": sound62,
    "音效/entity.generic.explode.1": sound63,
    "音效/entity.generic.explode.2": sound64,
    "音效/entity.generic.explode.3": sound65,
    "音效/entity.minecart.inside": sound66,
    "音效/entity.warden.nearby_close.3": sound67,
    "音效/epicfight.entity.hit.blunt.1": sound68,
    "音效/epicfight.entity.hit.clash": sound69,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound70,
    "音效/epicfight.sfx.slam_light": sound71,
    "音效/epicfight.skill.rocket_jump": sound72,
    "音效/item.elytra.flying": sound73,
    "音效/item.trident.hit.3": sound74,
    "音效/item.trident.throw.1": sound75,
  },
  表: soundTable,
};
export default soundUrl;
