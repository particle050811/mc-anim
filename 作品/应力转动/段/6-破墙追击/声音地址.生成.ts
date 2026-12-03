// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.basalt.break.1";
import sound1 from "asset:音效/block.deepslate.fall.1";
import sound2 from "asset:音效/block.deepslate.fall.2";
import sound3 from "asset:音效/block.deepslate.fall.3";
import sound4 from "asset:音效/block.deepslate.fall.4";
import sound5 from "asset:音效/block.deepslate.fall.5";
import sound6 from "asset:音效/block.deepslate_bricks.break.1";
import sound7 from "asset:音效/block.deepslate_bricks.break.4";
import sound8 from "asset:音效/block.deepslate_bricks.break.6";
import sound9 from "asset:音效/block.gravel.break.1";
import sound10 from "asset:音效/block.gravel.break.3";
import sound11 from "asset:音效/block.pointed_dripstone.land.1";
import sound12 from "asset:音效/block.pointed_dripstone.land.3";
import sound13 from "asset:音效/block.sculk_sensor.clicking.1";
import sound14 from "asset:音效/block.sculk_sensor.clicking.5";
import sound15 from "asset:音效/block.sculk_sensor.clicking.6";
import sound16 from "asset:音效/block.sculk_sensor.clicking_stop.2";
import sound17 from "asset:音效/block.sculk_sensor.clicking_stop.5";
import sound18 from "asset:音效/block.sculk_shrieker.shriek.5";
import sound19 from "asset:音效/block.stone.break.2";
import sound20 from "asset:音效/block.stone.break.3";
import sound21 from "asset:音效/block.tuff.break.1";
import sound22 from "asset:音效/cataclysm.ignis_impact.3";
import sound23 from "asset:音效/cataclysm.monstrosityland";
import sound24 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound25 from "asset:音效/efn.whoosh_heavy_1";
import sound26 from "asset:音效/efn.whoosh_heavy_2";
import sound27 from "asset:音效/efn.whoosh_heavy_3";
import sound28 from "asset:音效/efn.whoosh_heavy_4";
import sound29 from "asset:音效/entity.evoker.prepare_summon";
import sound30 from "asset:音效/entity.generic.big_fall";
import sound31 from "asset:音效/entity.generic.explode.1";
import sound32 from "asset:音效/entity.generic.explode.3";
import sound33 from "asset:音效/entity.vex.charge.2";
import sound34 from "asset:音效/entity.vex.charge.3";
import sound35 from "asset:音效/epicfight.sfx.slam_light";
import sound36 from "asset:音效/epicfight.skill.rocket_jump";
import sound37 from "asset:音效/item.elytra.flying";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.basalt.break.1": sound0,
    "音效/block.deepslate.fall.1": sound1,
    "音效/block.deepslate.fall.2": sound2,
    "音效/block.deepslate.fall.3": sound3,
    "音效/block.deepslate.fall.4": sound4,
    "音效/block.deepslate.fall.5": sound5,
    "音效/block.deepslate_bricks.break.1": sound6,
    "音效/block.deepslate_bricks.break.4": sound7,
    "音效/block.deepslate_bricks.break.6": sound8,
    "音效/block.gravel.break.1": sound9,
    "音效/block.gravel.break.3": sound10,
    "音效/block.pointed_dripstone.land.1": sound11,
    "音效/block.pointed_dripstone.land.3": sound12,
    "音效/block.sculk_sensor.clicking.1": sound13,
    "音效/block.sculk_sensor.clicking.5": sound14,
    "音效/block.sculk_sensor.clicking.6": sound15,
    "音效/block.sculk_sensor.clicking_stop.2": sound16,
    "音效/block.sculk_sensor.clicking_stop.5": sound17,
    "音效/block.sculk_shrieker.shriek.5": sound18,
    "音效/block.stone.break.2": sound19,
    "音效/block.stone.break.3": sound20,
    "音效/block.tuff.break.1": sound21,
    "音效/cataclysm.ignis_impact.3": sound22,
    "音效/cataclysm.monstrosityland": sound23,
    "音效/cataclysm.remnant_tail_slam_3": sound24,
    "音效/efn.whoosh_heavy_1": sound25,
    "音效/efn.whoosh_heavy_2": sound26,
    "音效/efn.whoosh_heavy_3": sound27,
    "音效/efn.whoosh_heavy_4": sound28,
    "音效/entity.evoker.prepare_summon": sound29,
    "音效/entity.generic.big_fall": sound30,
    "音效/entity.generic.explode.1": sound31,
    "音效/entity.generic.explode.3": sound32,
    "音效/entity.vex.charge.2": sound33,
    "音效/entity.vex.charge.3": sound34,
    "音效/epicfight.sfx.slam_light": sound35,
    "音效/epicfight.skill.rocket_jump": sound36,
    "音效/item.elytra.flying": sound37,
  },
  表: soundTable,
};
export default soundUrl;
