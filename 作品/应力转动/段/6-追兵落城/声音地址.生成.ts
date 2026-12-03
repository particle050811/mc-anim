// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.cave.5";
import sound1 from "asset:音效/block.deepslate.fall.2";
import sound2 from "asset:音效/block.deepslate_bricks.break.1";
import sound3 from "asset:音效/block.deepslate_bricks.break.3";
import sound4 from "asset:音效/block.deepslate_bricks.break.4";
import sound5 from "asset:音效/block.deepslate_bricks.break.6";
import sound6 from "asset:音效/block.gravel.break.4";
import sound7 from "asset:音效/block.pointed_dripstone.land.1";
import sound8 from "asset:音效/block.pointed_dripstone.land.3";
import sound9 from "asset:音效/block.pointed_dripstone.land.4";
import sound10 from "asset:音效/block.sculk_sensor.clicking.6";
import sound11 from "asset:音效/block.sculk_sensor.clicking_stop.1";
import sound12 from "asset:音效/block.sculk_shrieker.shriek.5";
import sound13 from "asset:音效/block.stone.break.2";
import sound14 from "asset:音效/block.stone.break.3";
import sound15 from "asset:音效/block.stone.break.4";
import sound16 from "asset:音效/block.tuff.break.2";
import sound17 from "asset:音效/cataclysm.monstrosityland";
import sound18 from "asset:音效/entity.generic.big_fall";
import sound19 from "asset:音效/entity.warden.nearby_close.4";
import sound20 from "asset:音效/epicfight.sfx.slam_light";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.cave.5": sound0,
    "音效/block.deepslate.fall.2": sound1,
    "音效/block.deepslate_bricks.break.1": sound2,
    "音效/block.deepslate_bricks.break.3": sound3,
    "音效/block.deepslate_bricks.break.4": sound4,
    "音效/block.deepslate_bricks.break.6": sound5,
    "音效/block.gravel.break.4": sound6,
    "音效/block.pointed_dripstone.land.1": sound7,
    "音效/block.pointed_dripstone.land.3": sound8,
    "音效/block.pointed_dripstone.land.4": sound9,
    "音效/block.sculk_sensor.clicking.6": sound10,
    "音效/block.sculk_sensor.clicking_stop.1": sound11,
    "音效/block.sculk_shrieker.shriek.5": sound12,
    "音效/block.stone.break.2": sound13,
    "音效/block.stone.break.3": sound14,
    "音效/block.stone.break.4": sound15,
    "音效/block.tuff.break.2": sound16,
    "音效/cataclysm.monstrosityland": sound17,
    "音效/entity.generic.big_fall": sound18,
    "音效/entity.warden.nearby_close.4": sound19,
    "音效/epicfight.sfx.slam_light": sound20,
  },
  表: soundTable,
};
export default soundUrl;
