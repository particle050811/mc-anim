// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/天堂陨落长弓-MI-RESPIRAR";
import sound1 from "asset:音效/block.amethyst_block.hit.3";
import sound2 from "asset:音效/cataclysm.ignis_impact.2";
import sound3 from "asset:音效/create.crafter_craft";
import sound4 from "asset:音效/entity.arrow.shoot";
import sound5 from "asset:音效/entity.ender_dragon.flap.3";
import sound6 from "asset:音效/item.armor.equip_iron.1";
import sound7 from "asset:音效/天陨/星尘铸成";
import sound8 from "asset:音效/天陨/星弦回鸣";
import sound9 from "asset:音效/天陨/水晶蓄势";
import sound10 from "asset:音效/天陨/离弦穿云";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/天堂陨落长弓-MI-RESPIRAR": sound0,
    "音效/block.amethyst_block.hit.3": sound1,
    "音效/cataclysm.ignis_impact.2": sound2,
    "音效/create.crafter_craft": sound3,
    "音效/entity.arrow.shoot": sound4,
    "音效/entity.ender_dragon.flap.3": sound5,
    "音效/item.armor.equip_iron.1": sound6,
    "音效/天陨/星尘铸成": sound7,
    "音效/天陨/星弦回鸣": sound8,
    "音效/天陨/水晶蓄势": sound9,
    "音效/天陨/离弦穿云": sound10,
  },
  表: soundTable,
};
export default soundUrl;
