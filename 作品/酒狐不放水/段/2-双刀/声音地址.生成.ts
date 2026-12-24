// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.hit.1";
import sound2 from "asset:音效/block.beacon.deactivate";
import sound3 from "asset:音效/block.deepslate_bricks.break.1";
import sound4 from "asset:音效/block.stone.step.1";
import sound5 from "asset:音效/block.stone.step.2";
import sound6 from "asset:音效/block.stone.step.3";
import sound7 from "asset:音效/block.stone.step.4";
import sound8 from "asset:音效/block.stone.step.5";
import sound9 from "asset:音效/block.stone.step.6";
import sound10 from "asset:音效/efn.dmc5_jc2";
import sound11 from "asset:音效/efn.whoosh_heavy_1";
import sound12 from "asset:音效/efn.whoosh_heavy_3";
import sound13 from "asset:音效/efn.whoosh_light_3";
import sound14 from "asset:音效/efn.yamato_in";
import sound15 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound16 from "asset:音效/epicfight.sfx.entity_move";
import sound17 from "asset:音效/irons_spellbooks.spell.gust.cast.3";
import sound18 from "asset:音效/item.armor.equip_generic.5";
import sound19 from "asset:音效/item.elytra.flying";
import sound20 from "asset:音效/诡厄巫法/goety.apostle_cast_spell.1";
import sound21 from "asset:音效/诡厄巫法/goety.rumble.1";
import sound22 from "asset:音效/诡厄巫法/goety.shock_cast.1";
import sound23 from "asset:音效/诡厄巫法/goety.soul_eat.2";
import sound24 from "asset:音效/诡厄巫法/goety.void_prepare_spell.1";
import sound25 from "asset:音效/诡厄巫法/goety.void_rift_open";
import sound26 from "asset:音效/诡厄巫法/goety.wall_disappear";
import sound27 from "asset:音效/诡厄巫法/goety.wall_erupt.1";
import sound28 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.hit.1": sound1,
    "音效/block.beacon.deactivate": sound2,
    "音效/block.deepslate_bricks.break.1": sound3,
    "音效/block.stone.step.1": sound4,
    "音效/block.stone.step.2": sound5,
    "音效/block.stone.step.3": sound6,
    "音效/block.stone.step.4": sound7,
    "音效/block.stone.step.5": sound8,
    "音效/block.stone.step.6": sound9,
    "音效/efn.dmc5_jc2": sound10,
    "音效/efn.whoosh_heavy_1": sound11,
    "音效/efn.whoosh_heavy_3": sound12,
    "音效/efn.whoosh_light_3": sound13,
    "音效/efn.yamato_in": sound14,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound15,
    "音效/epicfight.sfx.entity_move": sound16,
    "音效/irons_spellbooks.spell.gust.cast.3": sound17,
    "音效/item.armor.equip_generic.5": sound18,
    "音效/item.elytra.flying": sound19,
    "音效/诡厄巫法/goety.apostle_cast_spell.1": sound20,
    "音效/诡厄巫法/goety.rumble.1": sound21,
    "音效/诡厄巫法/goety.shock_cast.1": sound22,
    "音效/诡厄巫法/goety.soul_eat.2": sound23,
    "音效/诡厄巫法/goety.void_prepare_spell.1": sound24,
    "音效/诡厄巫法/goety.void_rift_open": sound25,
    "音效/诡厄巫法/goety.wall_disappear": sound26,
    "音效/诡厄巫法/goety.wall_erupt.1": sound27,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound28,
  },
  表: soundTable,
};
export default soundUrl;
