// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.cave.9";
import sound1 from "asset:音效/block.deepslate.fall.3";
import sound2 from "asset:音效/block.deepslate.fall.5";
import sound3 from "asset:音效/block.deepslate_bricks.break.5";
import sound4 from "asset:音效/block.pointed_dripstone.land.1";
import sound5 from "asset:音效/block.sculk_sensor.clicking.3";
import sound6 from "asset:音效/block.sculk_sensor.clicking_stop.3";
import sound7 from "asset:音效/block.sculk_shrieker.shriek.4";
import sound8 from "asset:音效/block.stone.break.4";
import sound9 from "asset:音效/block.wool.place.4";
import sound10 from "asset:音效/cataclysm.monstrosityland";
import sound11 from "asset:音效/efn.parry.2";
import sound12 from "asset:音效/entity.arrow.shoot";
import sound13 from "asset:音效/entity.generic.big_fall";
import sound14 from "asset:音效/entity.illusioner.prepare_mirror";
import sound15 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound16 from "asset:音效/epicfight.entity.hit.clash";
import sound17 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound18 from "asset:音效/epicfight.sfx.slam_light";
import sound19 from "asset:音效/item.trident.hit.3";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.cave.9": sound0,
    "音效/block.deepslate.fall.3": sound1,
    "音效/block.deepslate.fall.5": sound2,
    "音效/block.deepslate_bricks.break.5": sound3,
    "音效/block.pointed_dripstone.land.1": sound4,
    "音效/block.sculk_sensor.clicking.3": sound5,
    "音效/block.sculk_sensor.clicking_stop.3": sound6,
    "音效/block.sculk_shrieker.shriek.4": sound7,
    "音效/block.stone.break.4": sound8,
    "音效/block.wool.place.4": sound9,
    "音效/cataclysm.monstrosityland": sound10,
    "音效/efn.parry.2": sound11,
    "音效/entity.arrow.shoot": sound12,
    "音效/entity.generic.big_fall": sound13,
    "音效/entity.illusioner.prepare_mirror": sound14,
    "音效/epicfight.entity.hit.blunt.3": sound15,
    "音效/epicfight.entity.hit.clash": sound16,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound17,
    "音效/epicfight.sfx.slam_light": sound18,
    "音效/item.trident.hit.3": sound19,
  },
  表: soundTable,
};
export default soundUrl;
