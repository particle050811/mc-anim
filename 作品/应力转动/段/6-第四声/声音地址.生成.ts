// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.cave.13";
import sound1 from "asset:音效/block.basalt.break.3";
import sound2 from "asset:音效/block.deepslate.fall.2";
import sound3 from "asset:音效/block.deepslate.fall.4";
import sound4 from "asset:音效/block.deepslate.fall.5";
import sound5 from "asset:音效/block.deepslate_bricks.break.5";
import sound6 from "asset:音效/block.gravel.break.1";
import sound7 from "asset:音效/block.gravel.break.2";
import sound8 from "asset:音效/block.gravel.break.3";
import sound9 from "asset:音效/block.pointed_dripstone.land.1";
import sound10 from "asset:音效/block.pointed_dripstone.land.2";
import sound11 from "asset:音效/block.pointed_dripstone.land.3";
import sound12 from "asset:音效/block.sculk_sensor.clicking.1";
import sound13 from "asset:音效/block.sculk_sensor.clicking_stop.1";
import sound14 from "asset:音效/block.sculk_sensor.clicking_stop.2";
import sound15 from "asset:音效/block.sculk_sensor.clicking_stop.3";
import sound16 from "asset:音效/block.sculk_sensor.clicking_stop.4";
import sound17 from "asset:音效/block.sculk_shrieker.shriek.1";
import sound18 from "asset:音效/block.stone.break.4";
import sound19 from "asset:音效/block.tuff.break.2";
import sound20 from "asset:音效/block.tuff.break.4";
import sound21 from "asset:音效/block.wool.place.1";
import sound22 from "asset:音效/cataclysm.monstrosityland";
import sound23 from "asset:音效/cataclysm.remnant_stomp";
import sound24 from "asset:音效/cataclysm.sword_stomp";
import sound25 from "asset:音效/efn.parry.3";
import sound26 from "asset:音效/efn.whoosh_heavy_4";
import sound27 from "asset:音效/efn.yamato_in";
import sound28 from "asset:音效/entity.arrow.hit.3";
import sound29 from "asset:音效/entity.arrow.shoot";
import sound30 from "asset:音效/entity.firework_rocket.large_blast";
import sound31 from "asset:音效/entity.generic.explode.1";
import sound32 from "asset:音效/entity.generic.explode.2";
import sound33 from "asset:音效/entity.generic.explode.3";
import sound34 from "asset:音效/entity.minecart.inside";
import sound35 from "asset:音效/entity.warden.heartbeat.1";
import sound36 from "asset:音效/entity.warden.heartbeat.2";
import sound37 from "asset:音效/entity.warden.heartbeat.3";
import sound38 from "asset:音效/entity.warden.heartbeat.4";
import sound39 from "asset:音效/entity.warden.nearby_closest.1";
import sound40 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound41 from "asset:音效/epicfight.entity.hit.clash";
import sound42 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound43 from "asset:音效/item.elytra.flying";
import sound44 from "asset:音效/item.trident.hit.1";
import sound45 from "asset:音效/item.trident.throw.1";
import sound46 from "asset:音效/item.trident.throw.2";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.cave.13": sound0,
    "音效/block.basalt.break.3": sound1,
    "音效/block.deepslate.fall.2": sound2,
    "音效/block.deepslate.fall.4": sound3,
    "音效/block.deepslate.fall.5": sound4,
    "音效/block.deepslate_bricks.break.5": sound5,
    "音效/block.gravel.break.1": sound6,
    "音效/block.gravel.break.2": sound7,
    "音效/block.gravel.break.3": sound8,
    "音效/block.pointed_dripstone.land.1": sound9,
    "音效/block.pointed_dripstone.land.2": sound10,
    "音效/block.pointed_dripstone.land.3": sound11,
    "音效/block.sculk_sensor.clicking.1": sound12,
    "音效/block.sculk_sensor.clicking_stop.1": sound13,
    "音效/block.sculk_sensor.clicking_stop.2": sound14,
    "音效/block.sculk_sensor.clicking_stop.3": sound15,
    "音效/block.sculk_sensor.clicking_stop.4": sound16,
    "音效/block.sculk_shrieker.shriek.1": sound17,
    "音效/block.stone.break.4": sound18,
    "音效/block.tuff.break.2": sound19,
    "音效/block.tuff.break.4": sound20,
    "音效/block.wool.place.1": sound21,
    "音效/cataclysm.monstrosityland": sound22,
    "音效/cataclysm.remnant_stomp": sound23,
    "音效/cataclysm.sword_stomp": sound24,
    "音效/efn.parry.3": sound25,
    "音效/efn.whoosh_heavy_4": sound26,
    "音效/efn.yamato_in": sound27,
    "音效/entity.arrow.hit.3": sound28,
    "音效/entity.arrow.shoot": sound29,
    "音效/entity.firework_rocket.large_blast": sound30,
    "音效/entity.generic.explode.1": sound31,
    "音效/entity.generic.explode.2": sound32,
    "音效/entity.generic.explode.3": sound33,
    "音效/entity.minecart.inside": sound34,
    "音效/entity.warden.heartbeat.1": sound35,
    "音效/entity.warden.heartbeat.2": sound36,
    "音效/entity.warden.heartbeat.3": sound37,
    "音效/entity.warden.heartbeat.4": sound38,
    "音效/entity.warden.nearby_closest.1": sound39,
    "音效/epicfight.entity.hit.blunt.1": sound40,
    "音效/epicfight.entity.hit.clash": sound41,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound42,
    "音效/item.elytra.flying": sound43,
    "音效/item.trident.hit.1": sound44,
    "音效/item.trident.throw.1": sound45,
    "音效/item.trident.throw.2": sound46,
  },
  表: soundTable,
};
export default soundUrl;
