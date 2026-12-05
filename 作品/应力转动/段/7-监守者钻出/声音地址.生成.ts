// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.basalt.break.4";
import sound1 from "asset:音效/block.deepslate.fall.1";
import sound2 from "asset:音效/block.deepslate.fall.4";
import sound3 from "asset:音效/block.deepslate.fall.6";
import sound4 from "asset:音效/block.deepslate_bricks.break.2";
import sound5 from "asset:音效/block.deepslate_bricks.break.4";
import sound6 from "asset:音效/block.deepslate_bricks.break.6";
import sound7 from "asset:音效/block.deepslate_bricks.step.1";
import sound8 from "asset:音效/block.deepslate_bricks.step.2";
import sound9 from "asset:音效/block.deepslate_bricks.step.3";
import sound10 from "asset:音效/block.deepslate_bricks.step.4";
import sound11 from "asset:音效/block.deepslate_bricks.step.5";
import sound12 from "asset:音效/block.gravel.break.4";
import sound13 from "asset:音效/block.pointed_dripstone.land.1";
import sound14 from "asset:音效/block.pointed_dripstone.land.3";
import sound15 from "asset:音效/block.pointed_dripstone.land.4";
import sound16 from "asset:音效/block.sculk_sensor.clicking.3";
import sound17 from "asset:音效/block.sculk_sensor.clicking_stop.1";
import sound18 from "asset:音效/block.sculk_sensor.clicking_stop.2";
import sound19 from "asset:音效/block.stone.break.1";
import sound20 from "asset:音效/block.stone.break.2";
import sound21 from "asset:音效/block.stone.break.4";
import sound22 from "asset:音效/block.wool.break.4";
import sound23 from "asset:音效/cataclysm.monstrosityland";
import sound24 from "asset:音效/cataclysm.remnant_stomp";
import sound25 from "asset:音效/cataclysm.sword_stomp";
import sound26 from "asset:音效/efn.whoosh_heavy_2";
import sound27 from "asset:音效/efn.whoosh_light_3";
import sound28 from "asset:音效/entity.generic.big_fall";
import sound29 from "asset:音效/entity.warden.emerge";
import sound30 from "asset:音效/entity.warden.heartbeat.1";
import sound31 from "asset:音效/entity.warden.heartbeat.3";
import sound32 from "asset:音效/entity.warden.heartbeat.4";
import sound33 from "asset:音效/entity.warden.sniff.2";
import sound34 from "asset:音效/entity.warden.tendril_clicks.3";
import sound35 from "asset:音效/entity.warden.tendril_clicks.4";
import sound36 from "asset:音效/entity.warden.tendril_clicks.5";
import sound37 from "asset:音效/entity.warden.tendril_clicks.6";
import sound38 from "asset:音效/epicfight.sfx.slam_light";
import sound39 from "asset:音效/epicfight.skill.rocket_jump";
import sound40 from "asset:音效/item.armor.equip_generic.2";
import sound41 from "asset:音效/item.elytra.flying";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.basalt.break.4": sound0,
    "音效/block.deepslate.fall.1": sound1,
    "音效/block.deepslate.fall.4": sound2,
    "音效/block.deepslate.fall.6": sound3,
    "音效/block.deepslate_bricks.break.2": sound4,
    "音效/block.deepslate_bricks.break.4": sound5,
    "音效/block.deepslate_bricks.break.6": sound6,
    "音效/block.deepslate_bricks.step.1": sound7,
    "音效/block.deepslate_bricks.step.2": sound8,
    "音效/block.deepslate_bricks.step.3": sound9,
    "音效/block.deepslate_bricks.step.4": sound10,
    "音效/block.deepslate_bricks.step.5": sound11,
    "音效/block.gravel.break.4": sound12,
    "音效/block.pointed_dripstone.land.1": sound13,
    "音效/block.pointed_dripstone.land.3": sound14,
    "音效/block.pointed_dripstone.land.4": sound15,
    "音效/block.sculk_sensor.clicking.3": sound16,
    "音效/block.sculk_sensor.clicking_stop.1": sound17,
    "音效/block.sculk_sensor.clicking_stop.2": sound18,
    "音效/block.stone.break.1": sound19,
    "音效/block.stone.break.2": sound20,
    "音效/block.stone.break.4": sound21,
    "音效/block.wool.break.4": sound22,
    "音效/cataclysm.monstrosityland": sound23,
    "音效/cataclysm.remnant_stomp": sound24,
    "音效/cataclysm.sword_stomp": sound25,
    "音效/efn.whoosh_heavy_2": sound26,
    "音效/efn.whoosh_light_3": sound27,
    "音效/entity.generic.big_fall": sound28,
    "音效/entity.warden.emerge": sound29,
    "音效/entity.warden.heartbeat.1": sound30,
    "音效/entity.warden.heartbeat.3": sound31,
    "音效/entity.warden.heartbeat.4": sound32,
    "音效/entity.warden.sniff.2": sound33,
    "音效/entity.warden.tendril_clicks.3": sound34,
    "音效/entity.warden.tendril_clicks.4": sound35,
    "音效/entity.warden.tendril_clicks.5": sound36,
    "音效/entity.warden.tendril_clicks.6": sound37,
    "音效/epicfight.sfx.slam_light": sound38,
    "音效/epicfight.skill.rocket_jump": sound39,
    "音效/item.armor.equip_generic.2": sound40,
    "音效/item.elytra.flying": sound41,
  },
  表: soundTable,
};
export default soundUrl;
