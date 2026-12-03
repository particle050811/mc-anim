// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.cave.4";
import sound1 from "asset:音效/block.deepslate.fall.1";
import sound2 from "asset:音效/block.deepslate.fall.2";
import sound3 from "asset:音效/block.deepslate.fall.3";
import sound4 from "asset:音效/block.deepslate.fall.4";
import sound5 from "asset:音效/block.deepslate.fall.5";
import sound6 from "asset:音效/block.deepslate_bricks.break.1";
import sound7 from "asset:音效/block.deepslate_bricks.break.2";
import sound8 from "asset:音效/block.deepslate_bricks.break.3";
import sound9 from "asset:音效/block.deepslate_bricks.break.4";
import sound10 from "asset:音效/block.deepslate_bricks.step.1";
import sound11 from "asset:音效/block.deepslate_bricks.step.3";
import sound12 from "asset:音效/block.gravel.break.1";
import sound13 from "asset:音效/block.gravel.break.2";
import sound14 from "asset:音效/block.gravel.break.4";
import sound15 from "asset:音效/block.pointed_dripstone.land.3";
import sound16 from "asset:音效/block.pointed_dripstone.land.5";
import sound17 from "asset:音效/block.sculk_sensor.clicking.1";
import sound18 from "asset:音效/block.sculk_sensor.clicking.6";
import sound19 from "asset:音效/block.sculk_sensor.clicking_stop.4";
import sound20 from "asset:音效/block.sculk_sensor.clicking_stop.5";
import sound21 from "asset:音效/block.sculk_shrieker.shriek.5";
import sound22 from "asset:音效/block.stone.break.2";
import sound23 from "asset:音效/block.stone.break.3";
import sound24 from "asset:音效/block.stone.break.4";
import sound25 from "asset:音效/block.wool.place.2";
import sound26 from "asset:音效/block.wool.place.3";
import sound27 from "asset:音效/cataclysm.monstrosityland";
import sound28 from "asset:音效/cataclysm.remnant_stomp";
import sound29 from "asset:音效/efn.parry.4";
import sound30 from "asset:音效/efn.yamato_in";
import sound31 from "asset:音效/entity.arrow.hit.4";
import sound32 from "asset:音效/entity.arrow.shoot";
import sound33 from "asset:音效/entity.firework_rocket.large_blast";
import sound34 from "asset:音效/entity.generic.big_fall";
import sound35 from "asset:音效/entity.generic.explode.3";
import sound36 from "asset:音效/entity.generic.explode.4";
import sound37 from "asset:音效/entity.warden.heartbeat.1";
import sound38 from "asset:音效/entity.warden.heartbeat.3";
import sound39 from "asset:音效/entity.warden.heartbeat.4";
import sound40 from "asset:音效/entity.warden.nearby_closest.1";
import sound41 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound42 from "asset:音效/epicfight.entity.hit.clash";
import sound43 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound44 from "asset:音效/epicfight.sfx.slam_light";
import sound45 from "asset:音效/item.trident.hit.3";
import sound46 from "asset:音效/item.trident.throw.2";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.cave.4": sound0,
    "音效/block.deepslate.fall.1": sound1,
    "音效/block.deepslate.fall.2": sound2,
    "音效/block.deepslate.fall.3": sound3,
    "音效/block.deepslate.fall.4": sound4,
    "音效/block.deepslate.fall.5": sound5,
    "音效/block.deepslate_bricks.break.1": sound6,
    "音效/block.deepslate_bricks.break.2": sound7,
    "音效/block.deepslate_bricks.break.3": sound8,
    "音效/block.deepslate_bricks.break.4": sound9,
    "音效/block.deepslate_bricks.step.1": sound10,
    "音效/block.deepslate_bricks.step.3": sound11,
    "音效/block.gravel.break.1": sound12,
    "音效/block.gravel.break.2": sound13,
    "音效/block.gravel.break.4": sound14,
    "音效/block.pointed_dripstone.land.3": sound15,
    "音效/block.pointed_dripstone.land.5": sound16,
    "音效/block.sculk_sensor.clicking.1": sound17,
    "音效/block.sculk_sensor.clicking.6": sound18,
    "音效/block.sculk_sensor.clicking_stop.4": sound19,
    "音效/block.sculk_sensor.clicking_stop.5": sound20,
    "音效/block.sculk_shrieker.shriek.5": sound21,
    "音效/block.stone.break.2": sound22,
    "音效/block.stone.break.3": sound23,
    "音效/block.stone.break.4": sound24,
    "音效/block.wool.place.2": sound25,
    "音效/block.wool.place.3": sound26,
    "音效/cataclysm.monstrosityland": sound27,
    "音效/cataclysm.remnant_stomp": sound28,
    "音效/efn.parry.4": sound29,
    "音效/efn.yamato_in": sound30,
    "音效/entity.arrow.hit.4": sound31,
    "音效/entity.arrow.shoot": sound32,
    "音效/entity.firework_rocket.large_blast": sound33,
    "音效/entity.generic.big_fall": sound34,
    "音效/entity.generic.explode.3": sound35,
    "音效/entity.generic.explode.4": sound36,
    "音效/entity.warden.heartbeat.1": sound37,
    "音效/entity.warden.heartbeat.3": sound38,
    "音效/entity.warden.heartbeat.4": sound39,
    "音效/entity.warden.nearby_closest.1": sound40,
    "音效/epicfight.entity.hit.blunt.3": sound41,
    "音效/epicfight.entity.hit.clash": sound42,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound43,
    "音效/epicfight.sfx.slam_light": sound44,
    "音效/item.trident.hit.3": sound45,
    "音效/item.trident.throw.2": sound46,
  },
  表: soundTable,
};
export default soundUrl;
