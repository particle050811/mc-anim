// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/天堂陨落长弓-MI-RESPIRAR";
import sound1 from "asset:音效/block.lava.ambient";
import sound2 from "asset:音效/block.stone.break.3";
import sound3 from "asset:音效/entity.generic.explode.2";
import sound4 from "asset:音效/twilightforest.block.twilightforest.portal.whoosh";
import sound5 from "asset:音效/天陨/岩海崩腾";
import sound6 from "asset:音效/天陨/末地折跃";
import sound7 from "asset:音效/天陨/血月轰裂";
import sound8 from "asset:音效/天陨/裂隙分流";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/天堂陨落长弓-MI-RESPIRAR": sound0,
    "音效/block.lava.ambient": sound1,
    "音效/block.stone.break.3": sound2,
    "音效/entity.generic.explode.2": sound3,
    "音效/twilightforest.block.twilightforest.portal.whoosh": sound4,
    "音效/天陨/岩海崩腾": sound5,
    "音效/天陨/末地折跃": sound6,
    "音效/天陨/血月轰裂": sound7,
    "音效/天陨/裂隙分流": sound8,
  },
  表: soundTable,
};
export default soundUrl;
