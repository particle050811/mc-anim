// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配音/6-李樱-不是保护";
import sound1 from "asset:音效/ambient.cave.2";
import sound2 from "asset:音效/block.chest.close.2";
import sound3 from "asset:音效/block.chest.open";
import sound4 from "asset:音效/block.deepslate_bricks.break.1";
import sound5 from "asset:音效/block.wool.place.2";
import sound6 from "asset:音效/efn.whoosh_heavy_3";
import sound7 from "asset:音效/entity.generic.big_fall";
import sound8 from "asset:音效/epicfight.skill.rocket_jump";
import sound9 from "asset:音效/item.elytra.flying";

const soundUrl: SoundUrl = {
  urls: {
    "配音/6-李樱-不是保护": sound0,
    "音效/ambient.cave.2": sound1,
    "音效/block.chest.close.2": sound2,
    "音效/block.chest.open": sound3,
    "音效/block.deepslate_bricks.break.1": sound4,
    "音效/block.wool.place.2": sound5,
    "音效/efn.whoosh_heavy_3": sound6,
    "音效/entity.generic.big_fall": sound7,
    "音效/epicfight.skill.rocket_jump": sound8,
    "音效/item.elytra.flying": sound9,
  },
  表: soundTable,
};
export default soundUrl;
