// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.deepslate.fall.1";
import sound1 from "asset:音效/block.deepslate.fall.4";
import sound2 from "asset:音效/block.deepslate.fall.5";
import sound3 from "asset:音效/block.deepslate.fall.6";
import sound4 from "asset:音效/block.deepslate_bricks.break.1";
import sound5 from "asset:音效/block.deepslate_bricks.break.2";
import sound6 from "asset:音效/block.deepslate_bricks.break.5";
import sound7 from "asset:音效/block.gravel.break.3";
import sound8 from "asset:音效/block.pointed_dripstone.land.1";
import sound9 from "asset:音效/block.pointed_dripstone.land.4";
import sound10 from "asset:音效/block.sculk_sensor.clicking.3";
import sound11 from "asset:音效/block.sculk_sensor.clicking_stop.1";
import sound12 from "asset:音效/block.sculk_shrieker.shriek.2";
import sound13 from "asset:音效/block.stone.break.3";
import sound14 from "asset:音效/block.wool.break.4";
import sound15 from "asset:音效/block.wool.place.2";
import sound16 from "asset:音效/cataclysm.monstrosityland";
import sound17 from "asset:音效/cataclysm.remnant_shockwave";
import sound18 from "asset:音效/cataclysm.remnant_stomp";
import sound19 from "asset:音效/efn.whoosh_heavy_1";
import sound20 from "asset:音效/entity.evoker.cast_spell.2";
import sound21 from "asset:音效/entity.evoker.prepare_summon";
import sound22 from "asset:音效/entity.firework_rocket.large_blast";
import sound23 from "asset:音效/entity.generic.big_fall";
import sound24 from "asset:音效/entity.generic.explode.1";
import sound25 from "asset:音效/entity.generic.explode.3";
import sound26 from "asset:音效/entity.player.attack.knockback.4";
import sound27 from "asset:音效/entity.player.attack.strong.1";
import sound28 from "asset:音效/entity.player.attack.strong.2";
import sound29 from "asset:音效/entity.player.attack.strong.5";
import sound30 from "asset:音效/entity.vex.charge.2";
import sound31 from "asset:音效/entity.vex.charge.3";
import sound32 from "asset:音效/entity.vex.death.1";
import sound33 from "asset:音效/entity.vex.death.2";
import sound34 from "asset:音效/epicfight.entity.hit.blade.2";
import sound35 from "asset:音效/epicfight.entity.hit.blade.3";
import sound36 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound37 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound38 from "asset:音效/epicfight.sfx.slam_light";
import sound39 from "asset:音效/epicfight.skill.rocket_jump";
import sound40 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1";
import sound41 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound42 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3";
import sound43 from "asset:音效/item.elytra.flying";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.deepslate.fall.1": sound0,
    "音效/block.deepslate.fall.4": sound1,
    "音效/block.deepslate.fall.5": sound2,
    "音效/block.deepslate.fall.6": sound3,
    "音效/block.deepslate_bricks.break.1": sound4,
    "音效/block.deepslate_bricks.break.2": sound5,
    "音效/block.deepslate_bricks.break.5": sound6,
    "音效/block.gravel.break.3": sound7,
    "音效/block.pointed_dripstone.land.1": sound8,
    "音效/block.pointed_dripstone.land.4": sound9,
    "音效/block.sculk_sensor.clicking.3": sound10,
    "音效/block.sculk_sensor.clicking_stop.1": sound11,
    "音效/block.sculk_shrieker.shriek.2": sound12,
    "音效/block.stone.break.3": sound13,
    "音效/block.wool.break.4": sound14,
    "音效/block.wool.place.2": sound15,
    "音效/cataclysm.monstrosityland": sound16,
    "音效/cataclysm.remnant_shockwave": sound17,
    "音效/cataclysm.remnant_stomp": sound18,
    "音效/efn.whoosh_heavy_1": sound19,
    "音效/entity.evoker.cast_spell.2": sound20,
    "音效/entity.evoker.prepare_summon": sound21,
    "音效/entity.firework_rocket.large_blast": sound22,
    "音效/entity.generic.big_fall": sound23,
    "音效/entity.generic.explode.1": sound24,
    "音效/entity.generic.explode.3": sound25,
    "音效/entity.player.attack.knockback.4": sound26,
    "音效/entity.player.attack.strong.1": sound27,
    "音效/entity.player.attack.strong.2": sound28,
    "音效/entity.player.attack.strong.5": sound29,
    "音效/entity.vex.charge.2": sound30,
    "音效/entity.vex.charge.3": sound31,
    "音效/entity.vex.death.1": sound32,
    "音效/entity.vex.death.2": sound33,
    "音效/epicfight.entity.hit.blade.2": sound34,
    "音效/epicfight.entity.hit.blade.3": sound35,
    "音效/epicfight.entity.hit.blunt.1": sound36,
    "音效/epicfight.entity.hit.blunt.2": sound37,
    "音效/epicfight.sfx.slam_light": sound38,
    "音效/epicfight.skill.rocket_jump": sound39,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1": sound40,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound41,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3": sound42,
    "音效/item.elytra.flying": sound43,
  },
  表: soundTable,
};
export default soundUrl;
