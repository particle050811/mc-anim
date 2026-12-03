// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.deepslate.fall.2";
import sound1 from "asset:音效/block.deepslate.fall.4";
import sound2 from "asset:音效/block.deepslate.fall.6";
import sound3 from "asset:音效/block.deepslate_bricks.break.1";
import sound4 from "asset:音效/block.deepslate_bricks.break.2";
import sound5 from "asset:音效/block.deepslate_bricks.break.6";
import sound6 from "asset:音效/block.deepslate_bricks.step.1";
import sound7 from "asset:音效/block.deepslate_bricks.step.2";
import sound8 from "asset:音效/block.gravel.break.2";
import sound9 from "asset:音效/block.gravel.break.3";
import sound10 from "asset:音效/block.gravel.break.4";
import sound11 from "asset:音效/block.pointed_dripstone.land.1";
import sound12 from "asset:音效/block.pointed_dripstone.land.2";
import sound13 from "asset:音效/block.pointed_dripstone.land.3";
import sound14 from "asset:音效/block.pointed_dripstone.land.5";
import sound15 from "asset:音效/block.sculk_sensor.clicking.3";
import sound16 from "asset:音效/block.sculk_sensor.clicking_stop.1";
import sound17 from "asset:音效/block.sculk_sensor.clicking_stop.2";
import sound18 from "asset:音效/block.sculk_sensor.clicking_stop.4";
import sound19 from "asset:音效/block.sculk_shrieker.shriek.2";
import sound20 from "asset:音效/block.stone.break.1";
import sound21 from "asset:音效/block.stone.break.2";
import sound22 from "asset:音效/block.stone.break.4";
import sound23 from "asset:音效/block.tuff.break.1";
import sound24 from "asset:音效/block.tuff.break.2";
import sound25 from "asset:音效/block.tuff.break.3";
import sound26 from "asset:音效/block.wool.break.4";
import sound27 from "asset:音效/block.wool.place.2";
import sound28 from "asset:音效/cataclysm.monstrosityland";
import sound29 from "asset:音效/cataclysm.remnant_shockwave";
import sound30 from "asset:音效/cataclysm.remnant_stomp";
import sound31 from "asset:音效/entity.evoker.cast_spell.2";
import sound32 from "asset:音效/entity.evoker.prepare_summon";
import sound33 from "asset:音效/entity.firework_rocket.large_blast";
import sound34 from "asset:音效/entity.generic.big_fall";
import sound35 from "asset:音效/entity.generic.explode.1";
import sound36 from "asset:音效/entity.generic.explode.3";
import sound37 from "asset:音效/entity.generic.explode.4";
import sound38 from "asset:音效/entity.player.attack.knockback.1";
import sound39 from "asset:音效/entity.player.attack.knockback.4";
import sound40 from "asset:音效/entity.player.attack.strong.1";
import sound41 from "asset:音效/entity.player.attack.strong.3";
import sound42 from "asset:音效/entity.player.attack.strong.4";
import sound43 from "asset:音效/entity.player.attack.strong.5";
import sound44 from "asset:音效/entity.player.attack.strong.6";
import sound45 from "asset:音效/entity.vex.death.1";
import sound46 from "asset:音效/entity.vex.death.2";
import sound47 from "asset:音效/epicfight.entity.hit.blade.1";
import sound48 from "asset:音效/epicfight.entity.hit.blade.2";
import sound49 from "asset:音效/epicfight.entity.hit.blade.3";
import sound50 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound51 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound52 from "asset:音效/epicfight.sfx.slam_light";
import sound53 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound54 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.deepslate.fall.2": sound0,
    "音效/block.deepslate.fall.4": sound1,
    "音效/block.deepslate.fall.6": sound2,
    "音效/block.deepslate_bricks.break.1": sound3,
    "音效/block.deepslate_bricks.break.2": sound4,
    "音效/block.deepslate_bricks.break.6": sound5,
    "音效/block.deepslate_bricks.step.1": sound6,
    "音效/block.deepslate_bricks.step.2": sound7,
    "音效/block.gravel.break.2": sound8,
    "音效/block.gravel.break.3": sound9,
    "音效/block.gravel.break.4": sound10,
    "音效/block.pointed_dripstone.land.1": sound11,
    "音效/block.pointed_dripstone.land.2": sound12,
    "音效/block.pointed_dripstone.land.3": sound13,
    "音效/block.pointed_dripstone.land.5": sound14,
    "音效/block.sculk_sensor.clicking.3": sound15,
    "音效/block.sculk_sensor.clicking_stop.1": sound16,
    "音效/block.sculk_sensor.clicking_stop.2": sound17,
    "音效/block.sculk_sensor.clicking_stop.4": sound18,
    "音效/block.sculk_shrieker.shriek.2": sound19,
    "音效/block.stone.break.1": sound20,
    "音效/block.stone.break.2": sound21,
    "音效/block.stone.break.4": sound22,
    "音效/block.tuff.break.1": sound23,
    "音效/block.tuff.break.2": sound24,
    "音效/block.tuff.break.3": sound25,
    "音效/block.wool.break.4": sound26,
    "音效/block.wool.place.2": sound27,
    "音效/cataclysm.monstrosityland": sound28,
    "音效/cataclysm.remnant_shockwave": sound29,
    "音效/cataclysm.remnant_stomp": sound30,
    "音效/entity.evoker.cast_spell.2": sound31,
    "音效/entity.evoker.prepare_summon": sound32,
    "音效/entity.firework_rocket.large_blast": sound33,
    "音效/entity.generic.big_fall": sound34,
    "音效/entity.generic.explode.1": sound35,
    "音效/entity.generic.explode.3": sound36,
    "音效/entity.generic.explode.4": sound37,
    "音效/entity.player.attack.knockback.1": sound38,
    "音效/entity.player.attack.knockback.4": sound39,
    "音效/entity.player.attack.strong.1": sound40,
    "音效/entity.player.attack.strong.3": sound41,
    "音效/entity.player.attack.strong.4": sound42,
    "音效/entity.player.attack.strong.5": sound43,
    "音效/entity.player.attack.strong.6": sound44,
    "音效/entity.vex.death.1": sound45,
    "音效/entity.vex.death.2": sound46,
    "音效/epicfight.entity.hit.blade.1": sound47,
    "音效/epicfight.entity.hit.blade.2": sound48,
    "音效/epicfight.entity.hit.blade.3": sound49,
    "音效/epicfight.entity.hit.blunt.1": sound50,
    "音效/epicfight.entity.hit.blunt.3": sound51,
    "音效/epicfight.sfx.slam_light": sound52,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound53,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3": sound54,
  },
  表: soundTable,
};
export default soundUrl;
