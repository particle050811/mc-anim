import { defineSceneTimeline } from '@engine/段/窗口段.ts';

// BV1mQyCzaES8 的 58.00 秒原曲高音对上主裂，58.48 秒附近的低音回归对上内核第二击。
export const scoreIn = 42.25;
export const ruptureSec = 58 - scoreIn;
export const releaseSec = 11.85;
export const poseOrigin = 5.25;
export const handoverSec = 5.25;

export default defineSceneTimeline({
  scene: '1-天陨',
  events: {
    forge: { 在: { sec: 0 }, basis: '从无尽工具装配台开始' },
    witch: { 在: { sec: handoverSec }, basis: '催化剂收缩，在林间成弓并原位接到手心' },
    loose: { 在: { sec: releaseSec }, basis: '星光脱手，留出云层内的飞行时间' },
    escape: { 在: { sec: 12.25 }, basis: '跟主箭穿过云层' },
    rupture: { 在: { sec: ruptureSec }, basis: '高音起，母体破裂' },
    nether: { 在: { sec: 18.25 }, basis: '碎星向下界落下' },
    rings: { 在: { sec: 21.85 }, basis: '末地先见全环' },
    endIsland: { 在: { sec: 25.45 }, basis: '跟住一颗光点，俯冲至岛面' },
    sky: { 在: { sec: 29.05 }, basis: '浮岛底面与云海' },
    daybreak: { 在: { sec: 32.65 }, basis: '主世界复明' },
    out: { 在: { sec: 41.75 }, basis: '壳层散尽，晨风和弦音渐远' },
  },
  gainAutomation: [
    // 只在片头把原曲带入。出场由文件本身的尾音及 cue 末端淡出负责，全程不随动作改变音量。
    {target:{kind:'配乐'}, points:[
      {在:'forge',db:-38}, {在:{sec:.29},db:-15}, {在:{sec:.83},db:0},
    ]},
    {target:{names:['岩浆底声']},points:[{在:{sec:20.03},db:-Infinity},{在:{sec:20.21},db:0,curve:'equalPowerIn'}]},
    {target:{names:['星尘铸成']},points:[{在:{sec:2.45},db:-Infinity},{在:{sec:2.53},db:0}]},
    // 手中已是成品。略过原来飞向手心的几道近风，只留后续蓄势。
    {target:{names:['水晶蓄势']},points:[
      {在:{sec:6.46},db:-Infinity},{在:{sec:6.79},db:-10},{在:{sec:7.19},db:-3},{在:{sec:7.38},db:0},
    ]},
    {target:{names:['弦光过林']},points:[
      {在:{sec:6.80},db:0},{在:{sec:7.37},db:-4},{在:{sec:7.88},db:-11},{在:{sec:8.28},db:-Infinity},
    ]},
    {target:{names:['万岛齐发']},points:[{在:{sec:23.39},db:0},{在:{sec:24.05},db:-Infinity}]},
    {target:{kind:'非配乐'}, points:[
      {在:'forge',db:1}, {在:{sec:.84},db:3.2}, {在:{sec:3.14},db:2.2},
      {在:{sec:5.2},db:1.1}, {在:{sec:6.04},db:2.6}, {在:{sec:11.79},db:2.1},
      {在:{sec:12.47},db:2.7}, {在:{sec:14.85},db:2.3}, {在:'rupture',db:2.8},
      {在:{sec:16.47},db:1.1},{在:'nether',db:1.55},{在:{sec:35.75},db:0},
    ]},
  ],
  sound: [
    // 音源 80.75 秒后重回片头，留出原曲的自然混响，在下一句开始前结束。
    {asset:'配乐/天堂陨落长弓-MI-RESPIRAR',在:'forge',end:{sec:38.45},入点秒:scoreIn,loudness:-15,fadeOutSec:.38},
    {asset:'音效/block.fire.ambient',在:'forge',end:{sec:2.81},循环:true,fadeOutSec:.45,peakDb:-18},
    {asset:'音效/天陨/铸台合扣',在:'forge',peakDb:-10.7},
    {asset:'音效/block.anvil.land',在:{sec:.12},速率:.84,peakDb:-12},
    {asset:'音效/天陨/星尘铸成',在:{sec:.65},peakDb:-9},
    {asset:'音效/ui.button.click',在:{sec:.77},peakDb:-18},
    {asset:'音效/create.crafter_click.2',在:{sec:1.168},速率:.94,peakDb:-16},
    {asset:'音效/create.crafter_click.4',在:{sec:1.732},速率:1.09,peakDb:-17},
    {asset:'音效/create.crafter_craft',在:{sec:4.92},peakDb:-16},
    {asset:'音效/cataclysm.ignis_impact.2',在:{sec:5.395},peakDb:-17},
    {asset:'音效/天陨/水晶蓄势',在:{sec:5.43},peakDb:-8.5},
    {asset:'音效/天陨/弦光过林',在:{sec:5.45},peakDb:-12.8},
    {asset:'音效/block.amethyst_block.hit.3',在:{sec:5.56},速率:.68,peakDb:-16},
    {asset:'音效/item.armor.equip_iron.1',name:'接弓',在:{sec:5.76},peakDb:-17},
    {asset:'音效/entity.arrow.shoot',在:'loose',peakDb:-14},
    {asset:'音效/天陨/掠树破云',在:'loose',peakDb:-8.2},
    {asset:'音效/天陨/血月轰裂',在:{sec:15.38}},
    // 原版第 2 条爆炸在头部约 23 毫秒后起响，略降调，和壳层第一击同拍。
    {asset:'音效/entity.generic.explode.2',在:{sec:15.728},速率:.85,peakDb:-22.3},
    {asset:'音效/天陨/裂隙分流',在:{sec:16.60},peakDb:-12.4},
    // 每轨按爆声的实际电平写入。材质声提前 400 毫秒起，爆点与撞击同帧。
    {asset:'音效/天陨/岩海崩腾',在:{after:'nether',addSec:1}},
    {asset:'音效/block.stone.break.3',在:{sec:19.83},peakDb:-18},
    {asset:'音效/block.lava.ambient',name:'岩浆底声',在:{sec:20.03},end:'rings',循环:true,fadeOutSec:.34,peakDb:-18},
    {asset:'音效/天陨/末地折跃',在:{sec:21.53},peakDb:-11.5},
    {asset:'音效/twilightforest.block.twilightforest.portal.whoosh',在:{sec:21.63},速率:1.26,peakDb:-19},
    {asset:'音效/天陨/天际金雨',name:'万岛齐发',在:'rings',速率:1.12,peakDb:-19},
    {asset:'音效/entity.firework_rocket.large_blast_far',在:{after:'rings',addSec:1.39},peakDb:-14},
    {asset:'音效/天陨/环带闷雷',在:{after:'rings',addSec:1.39}},
    {asset:'音效/entity.generic.explode.4',在:{after:'rings',addSec:1.525},速率:1.04,peakDb:-14.9},
    {asset:'音效/天陨/外环俯冲',在:{sec:23.35},peakDb:-14.1},
    {asset:'音效/entity.lightning_bolt.impact.1',在:{sec:24.48},peakDb:-16},
    {asset:'音效/天陨/空岛炸裂',在:{after:'endIsland',addSec:1}},
    {asset:'音效/block.stone.break.1',在:{sec:27.01},peakDb:-18},
    {asset:'音效/天陨/天岛风铃',在:{sec:28.74},peakDb:-11.6},
    {asset:'音效/天陨/晶岩破空',在:{after:'sky',addSec:1}},
    {asset:'音效/block.glass.break.1',在:{sec:30.75},peakDb:-18},
    {asset:'音效/天陨/山林轰塌',在:{after:'daybreak',addSec:1}},
    {asset:'音效/block.stone.break.4',在:{sec:34.19},peakDb:-18},
    {asset:'音效/天陨/日照林梢',在:{sec:36.65},peakDb:-14.5},
  ],
});
