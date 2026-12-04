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
import sound16 from "asset:音效/block.sculk_sensor.clicking.2";
import sound17 from "asset:音效/block.sculk_sensor.clicking.5";
import sound18 from "asset:音效/block.sculk_sensor.clicking_stop.1";
import sound19 from "asset:音效/block.sculk_sensor.clicking_stop.4";
import sound20 from "asset:音效/block.sculk_sensor.clicking_stop.5";
import sound21 from "asset:音效/block.stone.break.1";
import sound22 from "asset:音效/block.stone.break.2";
import sound23 from "asset:音效/block.stone.break.4";
import sound24 from "asset:音效/block.wool.break.2";
import sound25 from "asset:音效/block.wool.break.4";
import sound26 from "asset:音效/cataclysm.monstrosityland";
import sound27 from "asset:音效/cataclysm.remnant_stomp";
import sound28 from "asset:音效/cataclysm.sword_stomp";
import sound29 from "asset:音效/efn.whoosh_heavy_2";
import sound30 from "asset:音效/efn.whoosh_light_3";
import sound31 from "asset:音效/entity.generic.big_fall";
import sound32 from "asset:音效/entity.warden.emerge";
import sound33 from "asset:音效/entity.warden.heartbeat.1";
import sound34 from "asset:音效/entity.warden.heartbeat.3";
import sound35 from "asset:音效/entity.warden.heartbeat.4";
import sound36 from "asset:音效/entity.warden.sniff.2";
import sound37 from "asset:音效/entity.warden.tendril_clicks.1";
import sound38 from "asset:音效/entity.warden.tendril_clicks.3";
import sound39 from "asset:音效/entity.warden.tendril_clicks.5";
import sound40 from "asset:音效/epicfight.sfx.slam_light";
import sound41 from "asset:音效/epicfight.skill.rocket_jump";
import sound42 from "asset:音效/item.armor.equip_generic.2";
import sound43 from "asset:音效/item.elytra.flying";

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
    "音效/block.sculk_sensor.clicking.2": sound16,
    "音效/block.sculk_sensor.clicking.5": sound17,
    "音效/block.sculk_sensor.clicking_stop.1": sound18,
    "音效/block.sculk_sensor.clicking_stop.4": sound19,
    "音效/block.sculk_sensor.clicking_stop.5": sound20,
    "音效/block.stone.break.1": sound21,
    "音效/block.stone.break.2": sound22,
    "音效/block.stone.break.4": sound23,
    "音效/block.wool.break.2": sound24,
    "音效/block.wool.break.4": sound25,
    "音效/cataclysm.monstrosityland": sound26,
    "音效/cataclysm.remnant_stomp": sound27,
    "音效/cataclysm.sword_stomp": sound28,
    "音效/efn.whoosh_heavy_2": sound29,
    "音效/efn.whoosh_light_3": sound30,
    "音效/entity.generic.big_fall": sound31,
    "音效/entity.warden.emerge": sound32,
    "音效/entity.warden.heartbeat.1": sound33,
    "音效/entity.warden.heartbeat.3": sound34,
    "音效/entity.warden.heartbeat.4": sound35,
    "音效/entity.warden.sniff.2": sound36,
    "音效/entity.warden.tendril_clicks.1": sound37,
    "音效/entity.warden.tendril_clicks.3": sound38,
    "音效/entity.warden.tendril_clicks.5": sound39,
    "音效/epicfight.sfx.slam_light": sound40,
    "音效/epicfight.skill.rocket_jump": sound41,
    "音效/item.armor.equip_generic.2": sound42,
    "音效/item.elytra.flying": sound43,
  },
  表: soundTable,
};
export default soundUrl;
