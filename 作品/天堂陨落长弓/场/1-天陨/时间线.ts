import { defineSceneTimeline } from '@engine/段/窗口段.ts';

// 音源 BV1mQyCzaES8 取 39.50 秒开始，约 58.00 秒高音抬头，随后低频回来。先亮再响，给主旋律让位。
export const scoreIn = 39.5;
export const ruptureSec = 58 - scoreIn;
export const releaseSec = 14.6;

export default defineSceneTimeline({
  scene: '1-天陨',
  events: {
    forge: { 在: { sec: 0 }, basis: '从工具装配台开始' },
    witch: { 在: { sec: 8 }, basis: '成弓锁画，接到酒狐手心' },
    loose: { 在: { sec: releaseSec }, basis: '星光脱手，留出云层内的飞行时间' },
    escape: { 在: { sec: 15 }, basis: '跟主箭穿过云层' },
    rupture: { 在: { sec: ruptureSec }, basis: '高音起，母体破裂' },
    nether: { 在: { sec: 21 }, basis: '碎星向下界落下' },
    rings: { 在: { sec: 24.6 }, basis: '末地先见全环' },
    endIsland: { 在: { sec: 28.2 }, basis: '跟住一颗光点，俯冲至岛面' },
    sky: { 在: { sec: 31.8 }, basis: '浮岛底面与云海' },
    daybreak: { 在: { sec: 35.4 }, basis: '主世界复明' },
    out: { 在: { sec: 40.5 }, basis: '留半拍日光和残响' },
  },
  gainAutomation: [
    {target:{kind:'配乐'}, points:[
      {在:'forge',db:-38}, {在:{sec:.29},db:-15}, {在:{sec:.83},db:-4}, {在:{sec:3.28},db:-4.1},
      {在:{sec:4.97},db:-3.4}, {在:{sec:5.77},db:-2.8}, {在:{sec:6.6},db:0},
      {在:{sec:8.1},db:-1.9}, {在:{sec:9.72},db:-3.1}, {在:{sec:11.13},db:-2.25},
      {在:{sec:13.74},db:-1.6}, {在:{sec:14.56},db:-5.2}, {在:{sec:15.48},db:-3.3},
      {在:{sec:16.9},db:0}, {在:{sec:18.47},db:0}, {在:{sec:18.88},db:-2.8},
      {在:{sec:19.66},db:-1.1}, {在:{sec:20.41},db:0},
    ]},
    {target:{kind:'非配乐'}, points:[
      {在:'forge',db:1}, {在:{sec:.84},db:3.2}, {在:{sec:3.14},db:2.2},
      {在:{sec:5.2},db:1.1}, {在:{sec:8.79},db:2.6}, {在:{sec:14.54},db:2.1},
      {在:{sec:15.22},db:2.7}, {在:{sec:17.6},db:2.3}, {在:'rupture',db:2.8},
      {在:{sec:19.22},db:1.1},{在:'nether',db:1.55},{在:{sec:38.5},db:0},
    ]},
  ],
  sound: [
    {asset:'配乐/天堂陨落长弓-MI-RESPIRAR',在:'forge',end:'out',入点秒:scoreIn,loudness:-15,fadeOutSec:1.25},
    {asset:'音效/block.fire.ambient',在:'forge',end:{sec:2.81},循环:true,peakDb:-18,fadeOutSec:.45},
    {asset:'音效/block.anvil.land',在:{sec:.12},peakDb:-12,速率:.84},
    {asset:'音效/天陨/星尘铸成',在:{sec:.65},peakDb:-10.5},
    {asset:'音效/ui.button.click',在:{sec:.77},peakDb:-18},
    {asset:'音效/create.crafter_click.2',在:{sec:1.2},peakDb:-16,速率:.94},
    {asset:'音效/create.crafter_click.4',在:{sec:1.74},peakDb:-17,速率:1.09},
    {asset:'音效/create.crafter_craft',在:{sec:4.92},peakDb:-16},
    {asset:'音效/cataclysm.ignis_impact.2',在:{sec:5.395},peakDb:-17},
    {asset:'音效/block.amethyst_block.hit.3',在:{sec:5.56},peakDb:-16,速率:.68},
    {asset:'音效/entity.ender_dragon.flap.3',在:{sec:7.88},peakDb:-18},
    {asset:'音效/天陨/水晶蓄势',在:{sec:8.18},peakDb:-10.5},
    {asset:'音效/item.armor.equip_iron.1',name:'接弓',在:{sec:9.11},peakDb:-17},
    {asset:'音效/entity.arrow.shoot',在:'loose',peakDb:-14},
    {asset:'音效/天陨/离弦穿云',在:'loose',peakDb:-10.5},
    // 第一声撕裂在素材内第 370 毫秒。高音落下后才给低音第二击。
    {asset:'音效/天陨/血月碎裂',在:{sec:18.13},peakDb:-8},
    {asset:'音效/block.glass.break.2',在:{sec:18.13},peakDb:-21,速率:.8},
    {asset:'音效/entity.lightning_bolt.thunder.2',在:{after:'rupture',addSec:.41},peakDb:-20,速率:.8},
    {asset:'音效/天陨/天际金雨',name:'破晓前锋',在:{sec:19.96},peakDb:-13.5},
    {asset:'音效/天陨/熔岩迸裂',在:{after:'nether',addSec:1.4},peakDb:-11.5},
    {asset:'音效/block.stone.break.3',在:{sec:22.58},peakDb:-16},
    {asset:'音效/天陨/天际金雨',name:'万岛齐发',在:'rings',peakDb:-16,速率:1.07},
    {asset:'音效/entity.firework_rocket.large_blast_far',在:{sec:25.99},peakDb:-19},
    {asset:'音效/entity.lightning_bolt.impact.1',在:{sec:27.23},peakDb:-16},
    {asset:'音效/天陨/天际金雨',name:'外岛上空',在:'endIsland',peakDb:-14.3},
    {asset:'音效/天陨/虚空回震',在:{after:'endIsland',addSec:1.4},peakDb:-11.5},
    {asset:'音效/block.stone.break.1',在:{sec:29.76},peakDb:-15},
    {asset:'音效/entity.generic.explode.4',在:{sec:30.31},peakDb:-16.5,速率:.69},
    {asset:'音效/天陨/天际金雨',name:'云层回音',在:'sky',peakDb:-14.5,速率:.94},
    {asset:'音效/天陨/浮岛崩散',在:{after:'sky',addSec:1.4},peakDb:-11.5},
    {asset:'音效/block.glass.break.1',在:{sec:33.5},peakDb:-16},
    {asset:'音效/天陨/天际金雨',name:'林海上空',在:'daybreak',peakDb:-14.5},
    {asset:'音效/天陨/晨光震地',在:{after:'daybreak',addSec:1.4},peakDb:-11},
    {asset:'音效/block.stone.break.4',在:{sec:36.94},peakDb:-16},
    {asset:'音效/block.amethyst_block.hit.2',在:{sec:38.15},peakDb:-13,end:'out',fadeOutSec:.74},
  ],
});
