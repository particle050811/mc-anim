// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.soul_sand_valley.additions.22";
import sound1 from "asset:音效/block.amethyst_block.hit.2";
import sound2 from "asset:音效/block.deepslate_bricks.step.1";
import sound3 from "asset:音效/block.deepslate_bricks.step.2";
import sound4 from "asset:音效/block.deepslate_bricks.step.3";
import sound5 from "asset:音效/block.deepslate_bricks.step.4";
import sound6 from "asset:音效/block.portal.trigger";
import sound7 from "asset:音效/block.sculk_sensor.clicking_stop.2";
import sound8 from "asset:音效/block.sculk_sensor.clicking_stop.5";
import sound9 from "asset:音效/block.wool.break.3";
import sound10 from "asset:音效/cataclysm.remnant_stomp";
import sound11 from "asset:音效/create.fwoomp";
import sound12 from "asset:音效/efn.parry.2";
import sound13 from "asset:音效/efn.whoosh_heavy_3";
import sound14 from "asset:音效/efn.yamato_in";
import sound15 from "asset:音效/entity.arrow.hit.2";
import sound16 from "asset:音效/entity.arrow.shoot";
import sound17 from "asset:音效/entity.ender_dragon.flap.3";
import sound18 from "asset:音效/entity.ender_dragon.flap.6";
import sound19 from "asset:音效/entity.illusioner.mirror_move.2";
import sound20 from "asset:音效/entity.minecart.inside";
import sound21 from "asset:音效/entity.warden.emerge";
import sound22 from "asset:音效/entity.warden.heartbeat.2";
import sound23 from "asset:音效/entity.warden.heartbeat.3";
import sound24 from "asset:音效/entity.warden.heartbeat.4";
import sound25 from "asset:音效/entity.warden.hurt.2";
import sound26 from "asset:音效/entity.warden.roar.3";
import sound27 from "asset:音效/entity.warden.sniff.3";
import sound28 from "asset:音效/entity.warden.tendril_clicks.1";
import sound29 from "asset:音效/entity.warden.tendril_clicks.2";
import sound30 from "asset:音效/entity.warden.tendril_clicks.3";
import sound31 from "asset:音效/entity.warden.tendril_clicks.5";
import sound32 from "asset:音效/entity.warden.tendril_clicks.6";
import sound33 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound34 from "asset:音效/epicfight.entity.hit.clash";
import sound35 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound36 from "asset:音效/irons_spellbooks.spell.gust.cast.3";
import sound37 from "asset:音效/irons_spellbooks.spell.gust.charge";
import sound38 from "asset:音效/item.elytra.flying";
import sound39 from "asset:音效/item.trident.hit.2";
import sound40 from "asset:音效/item.trident.throw.2";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.soul_sand_valley.additions.22": sound0,
    "音效/block.amethyst_block.hit.2": sound1,
    "音效/block.deepslate_bricks.step.1": sound2,
    "音效/block.deepslate_bricks.step.2": sound3,
    "音效/block.deepslate_bricks.step.3": sound4,
    "音效/block.deepslate_bricks.step.4": sound5,
    "音效/block.portal.trigger": sound6,
    "音效/block.sculk_sensor.clicking_stop.2": sound7,
    "音效/block.sculk_sensor.clicking_stop.5": sound8,
    "音效/block.wool.break.3": sound9,
    "音效/cataclysm.remnant_stomp": sound10,
    "音效/create.fwoomp": sound11,
    "音效/efn.parry.2": sound12,
    "音效/efn.whoosh_heavy_3": sound13,
    "音效/efn.yamato_in": sound14,
    "音效/entity.arrow.hit.2": sound15,
    "音效/entity.arrow.shoot": sound16,
    "音效/entity.ender_dragon.flap.3": sound17,
    "音效/entity.ender_dragon.flap.6": sound18,
    "音效/entity.illusioner.mirror_move.2": sound19,
    "音效/entity.minecart.inside": sound20,
    "音效/entity.warden.emerge": sound21,
    "音效/entity.warden.heartbeat.2": sound22,
    "音效/entity.warden.heartbeat.3": sound23,
    "音效/entity.warden.heartbeat.4": sound24,
    "音效/entity.warden.hurt.2": sound25,
    "音效/entity.warden.roar.3": sound26,
    "音效/entity.warden.sniff.3": sound27,
    "音效/entity.warden.tendril_clicks.1": sound28,
    "音效/entity.warden.tendril_clicks.2": sound29,
    "音效/entity.warden.tendril_clicks.3": sound30,
    "音效/entity.warden.tendril_clicks.5": sound31,
    "音效/entity.warden.tendril_clicks.6": sound32,
    "音效/epicfight.entity.hit.blunt.3": sound33,
    "音效/epicfight.entity.hit.clash": sound34,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound35,
    "音效/irons_spellbooks.spell.gust.cast.3": sound36,
    "音效/irons_spellbooks.spell.gust.charge": sound37,
    "音效/item.elytra.flying": sound38,
    "音效/item.trident.hit.2": sound39,
    "音效/item.trident.throw.2": sound40,
  },
  表: soundTable,
};
export default soundUrl;
