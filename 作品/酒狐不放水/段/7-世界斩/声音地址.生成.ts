// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.2";
import sound2 from "asset:音效/block.amethyst_block.hit.1";
import sound3 from "asset:音效/block.amethyst_block.hit.10";
import sound4 from "asset:音效/block.amethyst_block.hit.3";
import sound5 from "asset:音效/block.amethyst_block.hit.5";
import sound6 from "asset:音效/block.amethyst_block.hit.8";
import sound7 from "asset:音效/block.amethyst_block.hit.9";
import sound8 from "asset:音效/block.basalt.break.1";
import sound9 from "asset:音效/block.basalt.break.3";
import sound10 from "asset:音效/block.deepslate.fall.1";
import sound11 from "asset:音效/block.deepslate.fall.3";
import sound12 from "asset:音效/block.deepslate.fall.5";
import sound13 from "asset:音效/block.deepslate_bricks.break.3";
import sound14 from "asset:音效/block.deepslate_bricks.break.6";
import sound15 from "asset:音效/block.glass.break.1";
import sound16 from "asset:音效/block.gravel.break.1";
import sound17 from "asset:音效/block.gravel.break.3";
import sound18 from "asset:音效/block.pointed_dripstone.land.5";
import sound19 from "asset:音效/block.stone.break.2";
import sound20 from "asset:音效/block.stone.break.4";
import sound21 from "asset:音效/block.tuff.break.1";
import sound22 from "asset:音效/block.tuff.break.2";
import sound23 from "asset:音效/block.tuff.break.4";
import sound24 from "asset:音效/cataclysm.ignis_impact.2";
import sound25 from "asset:音效/cataclysm.remnant_stomp";
import sound26 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound27 from "asset:音效/cataclysm.strongswingattack.2";
import sound28 from "asset:音效/cataclysm.sword_stomp";
import sound29 from "asset:音效/efn.whoosh_heavy_4";
import sound30 from "asset:音效/entity.generic.big_fall";
import sound31 from "asset:音效/entity.generic.explode.4";
import sound32 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound33 from "asset:音效/诡厄巫法/goety.thunder_strike_fast.1";
import sound34 from "asset:音效/诡厄巫法/goety.wind_blast.1";
import sound35 from "asset:音效/酒狐不放水/ambient.basalt_deltas.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.2": sound1,
    "音效/block.amethyst_block.hit.1": sound2,
    "音效/block.amethyst_block.hit.10": sound3,
    "音效/block.amethyst_block.hit.3": sound4,
    "音效/block.amethyst_block.hit.5": sound5,
    "音效/block.amethyst_block.hit.8": sound6,
    "音效/block.amethyst_block.hit.9": sound7,
    "音效/block.basalt.break.1": sound8,
    "音效/block.basalt.break.3": sound9,
    "音效/block.deepslate.fall.1": sound10,
    "音效/block.deepslate.fall.3": sound11,
    "音效/block.deepslate.fall.5": sound12,
    "音效/block.deepslate_bricks.break.3": sound13,
    "音效/block.deepslate_bricks.break.6": sound14,
    "音效/block.glass.break.1": sound15,
    "音效/block.gravel.break.1": sound16,
    "音效/block.gravel.break.3": sound17,
    "音效/block.pointed_dripstone.land.5": sound18,
    "音效/block.stone.break.2": sound19,
    "音效/block.stone.break.4": sound20,
    "音效/block.tuff.break.1": sound21,
    "音效/block.tuff.break.2": sound22,
    "音效/block.tuff.break.4": sound23,
    "音效/cataclysm.ignis_impact.2": sound24,
    "音效/cataclysm.remnant_stomp": sound25,
    "音效/cataclysm.remnant_tail_slam_3": sound26,
    "音效/cataclysm.strongswingattack.2": sound27,
    "音效/cataclysm.sword_stomp": sound28,
    "音效/efn.whoosh_heavy_4": sound29,
    "音效/entity.generic.big_fall": sound30,
    "音效/entity.generic.explode.4": sound31,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound32,
    "音效/诡厄巫法/goety.thunder_strike_fast.1": sound33,
    "音效/诡厄巫法/goety.wind_blast.1": sound34,
    "音效/酒狐不放水/ambient.basalt_deltas.loop": sound35,
  },
  表: soundTable,
};
export default soundUrl;
