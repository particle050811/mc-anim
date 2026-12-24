// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.hit.1";
import sound2 from "asset:音效/block.beacon.deactivate";
import sound3 from "asset:音效/efn.dmc5_jc2";
import sound4 from "asset:音效/efn.whoosh_heavy_1";
import sound5 from "asset:音效/efn.whoosh_light_3";
import sound6 from "asset:音效/efn.yamato_in";
import sound7 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound8 from "asset:音效/irons_spellbooks.spell.gust.cast.3";
import sound9 from "asset:音效/item.armor.equip_generic.5";
import sound10 from "asset:音效/诡厄巫法/goety.shock_cast.1";
import sound11 from "asset:音效/诡厄巫法/goety.soul_eat.2";
import sound12 from "asset:音效/诡厄巫法/goety.void_prepare_spell.1";
import sound13 from "asset:音效/诡厄巫法/goety.void_rift_open";
import sound14 from "asset:音效/诡厄巫法/goety.wall_disappear";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.hit.1": sound1,
    "音效/block.beacon.deactivate": sound2,
    "音效/efn.dmc5_jc2": sound3,
    "音效/efn.whoosh_heavy_1": sound4,
    "音效/efn.whoosh_light_3": sound5,
    "音效/efn.yamato_in": sound6,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound7,
    "音效/irons_spellbooks.spell.gust.cast.3": sound8,
    "音效/item.armor.equip_generic.5": sound9,
    "音效/诡厄巫法/goety.shock_cast.1": sound10,
    "音效/诡厄巫法/goety.soul_eat.2": sound11,
    "音效/诡厄巫法/goety.void_prepare_spell.1": sound12,
    "音效/诡厄巫法/goety.void_rift_open": sound13,
    "音效/诡厄巫法/goety.wall_disappear": sound14,
  },
  表: soundTable,
};
export default soundUrl;
