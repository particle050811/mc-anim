// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.anvil.land";
import sound1 from "asset:音效/block.deepslate.fall.4";
import sound2 from "asset:音效/block.deepslate.fall.5";
import sound3 from "asset:音效/block.deepslate_bricks.break.2";
import sound4 from "asset:音效/block.deepslate_bricks.break.6";
import sound5 from "asset:音效/block.gravel.break.2";
import sound6 from "asset:音效/block.stone.break.1";
import sound7 from "asset:音效/cataclysm.heavy_smash";
import sound8 from "asset:音效/cataclysm.monstrosityland";
import sound9 from "asset:音效/cataclysm.sword_stomp";
import sound10 from "asset:音效/efn.whoosh_heavy_4";
import sound11 from "asset:音效/entity.generic.big_fall";
import sound12 from "asset:音效/entity.lightning_bolt.thunder.3";
import sound13 from "asset:音效/entity.player.attack.crit.2";
import sound14 from "asset:音效/entity.warden.angry.1";
import sound15 from "asset:音效/entity.warden.angry.3";
import sound16 from "asset:音效/entity.warden.heartbeat.1";
import sound17 from "asset:音效/entity.warden.heartbeat.2";
import sound18 from "asset:音效/entity.warden.heartbeat.3";
import sound19 from "asset:音效/entity.warden.heartbeat.4";
import sound20 from "asset:音效/entity.warden.hurt.4";
import sound21 from "asset:音效/entity.warden.sonic_charge.4";
import sound22 from "asset:音效/entity.warden.step.2";
import sound23 from "asset:音效/entity.zombie.attack_iron_door.1";
import sound24 from "asset:音效/epicfight.sfx.slam_light";
import sound25 from "asset:音效/epicfight.skill.rocket_jump";
import sound26 from "asset:音效/irons_spellbooks.entity.dead_king.attack_slam";
import sound27 from "asset:音效/item.elytra.flying";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.anvil.land": sound0,
    "音效/block.deepslate.fall.4": sound1,
    "音效/block.deepslate.fall.5": sound2,
    "音效/block.deepslate_bricks.break.2": sound3,
    "音效/block.deepslate_bricks.break.6": sound4,
    "音效/block.gravel.break.2": sound5,
    "音效/block.stone.break.1": sound6,
    "音效/cataclysm.heavy_smash": sound7,
    "音效/cataclysm.monstrosityland": sound8,
    "音效/cataclysm.sword_stomp": sound9,
    "音效/efn.whoosh_heavy_4": sound10,
    "音效/entity.generic.big_fall": sound11,
    "音效/entity.lightning_bolt.thunder.3": sound12,
    "音效/entity.player.attack.crit.2": sound13,
    "音效/entity.warden.angry.1": sound14,
    "音效/entity.warden.angry.3": sound15,
    "音效/entity.warden.heartbeat.1": sound16,
    "音效/entity.warden.heartbeat.2": sound17,
    "音效/entity.warden.heartbeat.3": sound18,
    "音效/entity.warden.heartbeat.4": sound19,
    "音效/entity.warden.hurt.4": sound20,
    "音效/entity.warden.sonic_charge.4": sound21,
    "音效/entity.warden.step.2": sound22,
    "音效/entity.zombie.attack_iron_door.1": sound23,
    "音效/epicfight.sfx.slam_light": sound24,
    "音效/epicfight.skill.rocket_jump": sound25,
    "音效/irons_spellbooks.entity.dead_king.attack_slam": sound26,
    "音效/item.elytra.flying": sound27,
  },
  表: soundTable,
};
export default soundUrl;
