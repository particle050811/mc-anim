// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.deepslate_bricks.step.1";
import sound1 from "asset:音效/block.deepslate_bricks.step.2";
import sound2 from "asset:音效/block.deepslate_bricks.step.4";
import sound3 from "asset:音效/block.deepslate_bricks.step.5";
import sound4 from "asset:音效/block.wool.break.3";
import sound5 from "asset:音效/efn.parry.1";
import sound6 from "asset:音效/efn.yamato_in";
import sound7 from "asset:音效/entity.arrow.hit.2";
import sound8 from "asset:音效/entity.arrow.shoot";
import sound9 from "asset:音效/entity.warden.emerge";
import sound10 from "asset:音效/entity.warden.heartbeat.1";
import sound11 from "asset:音效/entity.warden.heartbeat.2";
import sound12 from "asset:音效/entity.warden.heartbeat.3";
import sound13 from "asset:音效/entity.warden.heartbeat.4";
import sound14 from "asset:音效/entity.warden.hurt.3";
import sound15 from "asset:音效/entity.warden.roar.3";
import sound16 from "asset:音效/entity.warden.sniff.2";
import sound17 from "asset:音效/entity.warden.tendril_clicks.1";
import sound18 from "asset:音效/entity.warden.tendril_clicks.3";
import sound19 from "asset:音效/entity.warden.tendril_clicks.4";
import sound20 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound21 from "asset:音效/epicfight.entity.hit.clash";
import sound22 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound23 from "asset:音效/item.elytra.flying";
import sound24 from "asset:音效/item.trident.hit.1";
import sound25 from "asset:音效/item.trident.throw.2";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.deepslate_bricks.step.1": sound0,
    "音效/block.deepslate_bricks.step.2": sound1,
    "音效/block.deepslate_bricks.step.4": sound2,
    "音效/block.deepslate_bricks.step.5": sound3,
    "音效/block.wool.break.3": sound4,
    "音效/efn.parry.1": sound5,
    "音效/efn.yamato_in": sound6,
    "音效/entity.arrow.hit.2": sound7,
    "音效/entity.arrow.shoot": sound8,
    "音效/entity.warden.emerge": sound9,
    "音效/entity.warden.heartbeat.1": sound10,
    "音效/entity.warden.heartbeat.2": sound11,
    "音效/entity.warden.heartbeat.3": sound12,
    "音效/entity.warden.heartbeat.4": sound13,
    "音效/entity.warden.hurt.3": sound14,
    "音效/entity.warden.roar.3": sound15,
    "音效/entity.warden.sniff.2": sound16,
    "音效/entity.warden.tendril_clicks.1": sound17,
    "音效/entity.warden.tendril_clicks.3": sound18,
    "音效/entity.warden.tendril_clicks.4": sound19,
    "音效/epicfight.entity.hit.blunt.1": sound20,
    "音效/epicfight.entity.hit.clash": sound21,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound22,
    "音效/item.elytra.flying": sound23,
    "音效/item.trident.hit.1": sound24,
    "音效/item.trident.throw.2": sound25,
  },
  表: soundTable,
};
export default soundUrl;
