import { defineSceneTimeline } from '@engine/段/窗口段.ts';

// 音源 BV1mQyCzaES8 取 39.50 秒开始，约 58.00 秒高音抬头，随后低频回来。先亮再响，给主旋律让位。
export const scoreIn = 39.5;
export const ruptureSec = 58 - scoreIn;
export const releaseSec = 14.6;
// 成弓的余光已经在林地里。原先的八秒只用作角色表演的动作计时原点。
export const poseOrigin = 8;
export const handoverSec = 5.25;

export default defineSceneTimeline({
  scene: '1-天陨',
  events: {
    forge: { 在: { sec: 0 }, basis: '从工具装配台开始' },
    witch: { 在: { sec: handoverSec }, basis: '催化剂收缩，弓在林间成形' },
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
      {在:{sec:4.97},db:-3.4}, {在:{sec:5.77},db:-3.8}, {在:{sec:6.6},db:-.7},
      {在:{sec:7.93},db:-4.4}, {在:{sec:9.14},db:-4.6}, {在:{sec:10.12},db:-4.8}, {在:{sec:11.13},db:-3.4},
      {在:{sec:13.74},db:-2.2}, {在:{sec:14.38},db:-3.8}, {在:{sec:14.52},db:-10.2},
      {在:{sec:14.63},db:-7.1}, {在:{sec:14.99},db:-2.2}, {在:{sec:15.43},db:-4.3},
      {在:{sec:16.9},db:0}, {在:{sec:17.93},db:-1.7}, {在:{sec:18.13},db:-3.9},
      {在:{sec:18.33},db:-6.6}, {在:{sec:18.415},db:-9.2}, {在:{sec:18.50},db:0}, {在:{sec:18.88},db:-2.6},
      {在:{sec:19.66},db:-1.1}, {在:{sec:20.41},db:0},
      // 每次撞地前先给主歌留完整一句，然后降低四分之一到半拍，事后回到原曲。
      {在:{sec:22.22},db:-.9}, {在:{sec:22.38},db:-4.8}, {在:{sec:22.65},db:-3.8}, {在:{sec:23.24},db:-.7},
      {在:{sec:24.33},db:-.7}, {在:'rings',db:-4.8}, {在:{sec:25.23},db:0},
      {在:{sec:27.1},db:-1.1}, {在:{sec:27.33},db:-2.6}, {在:{sec:28.67},db:0},
      {在:{sec:29.33},db:-.6}, {在:{sec:29.58},db:-5.1}, {在:{sec:29.88},db:-4.6},
      {在:{sec:30.45},db:-2.2}, {在:{sec:31.4},db:0}, {在:'sky',db:-4.3},
      {在:{sec:32.96},db:0}, {在:{sec:33.18},db:-3.4}, {在:{sec:33.54},db:-2.3}, {在:{sec:34.05},db:0},
      {在:{sec:36.52},db:-.3}, {在:{sec:36.78},db:-4.4}, {在:{sec:37.18},db:-3.2}, {在:{sec:37.93},db:-.9},
      {在:{sec:38.78},db:-1.8},{在:{sec:39.58},db:-6.1},{在:{sec:40.14},db:-14},
    ]},
    {target:{names:['岩浆底声']},points:[{在:{sec:22.78},db:-Infinity},{在:{sec:22.96},db:0,curve:'equalPowerIn'}]},
    {target:{names:['碎裂']}, points:[
      {在:{sec:18.265},db:0},{在:{sec:18.402},db:-8},{在:{sec:18.49},db:0},
    ]},
    {target:{kind:'非配乐'}, points:[
      {在:'forge',db:1}, {在:{sec:.84},db:3.2}, {在:{sec:3.14},db:2.2},
      {在:{sec:5.2},db:1.1}, {在:{sec:8.79},db:2.6}, {在:{sec:14.54},db:2.1},
      {在:{sec:15.22},db:2.7}, {在:{sec:17.6},db:2.3}, {在:'rupture',db:2.8},
      {在:{sec:19.22},db:1.1},{在:'nether',db:1.55},{在:{sec:38.5},db:0},
    ]},
  ],
  sound: [
    {asset:'配乐/天堂陨落长弓-MI-RESPIRAR',在:'forge',end:'out',入点秒:scoreIn,loudness:-15,fadeOutSec:1.57},
    {asset:'音效/block.fire.ambient',在:'forge',end:{sec:2.81},循环:true,peakDb:-18,fadeOutSec:.45},
    {asset:'音效/block.anvil.land',在:{sec:.12},peakDb:-12,速率:.84},
    {asset:'音效/天陨/星尘铸成',在:{sec:.65},peakDb:-9},
    {asset:'音效/ui.button.click',在:{sec:.77},peakDb:-18},
    {asset:'音效/create.crafter_click.2',在:{sec:1.2},peakDb:-16,速率:.94},
    {asset:'音效/create.crafter_click.4',在:{sec:1.74},peakDb:-17,速率:1.09},
    {asset:'音效/create.crafter_craft',在:{sec:4.92},peakDb:-16},
    {asset:'音效/cataclysm.ignis_impact.2',在:{sec:5.395},peakDb:-17},
    {asset:'音效/block.amethyst_block.hit.3',在:{sec:5.56},peakDb:-16,速率:.68},
    {asset:'音效/天陨/星弦回鸣',在:{sec:5.59},peakDb:-15.1},
    {asset:'音效/entity.ender_dragon.flap.3',在:{sec:7.88},peakDb:-18},
    {asset:'音效/天陨/水晶蓄势',在:{sec:8.18},peakDb:-8.5},
    {asset:'音效/item.armor.equip_iron.1',name:'接弓',在:{sec:9.11},peakDb:-17},
    {asset:'音效/entity.arrow.shoot',在:'loose',peakDb:-14},
    {asset:'音效/天陨/离弦穿云',在:'loose',peakDb:-10.5},
    // 第一声撕裂在素材内第 370 毫秒。高音落下后才给低音第二击。
    {asset:'音效/天陨/血月碎裂',name:'碎裂',在:{sec:18.13},peakDb:-8},
    {asset:'音效/block.glass.break.2',在:{sec:18.13},peakDb:-21,速率:.8},
    {asset:'音效/entity.lightning_bolt.thunder.2',在:{after:'rupture',addSec:.41},peakDb:-20,速率:.8},
    {asset:'音效/天陨/天际金雨',name:'破晓前锋',在:{sec:19.96},peakDb:-15.5},
    {asset:'音效/天陨/熔岩迸裂',在:{after:'nether',addSec:1.4},peakDb:-10.2},
    {asset:'音效/block.lava.ambient',name:'岩浆底声',在:{sec:22.78},end:'rings',循环:true,peakDb:-18,fadeOutSec:.34},
    {asset:'音效/天陨/末地折跃',在:{sec:24.28},peakDb:-11.5},
    {asset:'音效/twilightforest.block.twilightforest.portal.whoosh',在:{sec:24.38},peakDb:-19,速率:1.26},
    {asset:'音效/block.stone.break.3',在:{sec:22.58},peakDb:-16},
    {asset:'音效/天陨/天际金雨',name:'万岛齐发',在:'rings',peakDb:-19,速率:1.12},
    {asset:'音效/entity.firework_rocket.large_blast_far',在:{sec:25.99},peakDb:-19},
    {asset:'音效/entity.lightning_bolt.impact.1',在:{sec:27.23},peakDb:-16},
    {asset:'音效/天陨/天际金雨',name:'外岛上空',在:'endIsland',peakDb:-17.7,速率:1.14},
    {asset:'音效/天陨/虚空回震',在:{after:'endIsland',addSec:1.4},peakDb:-9.2},
    {asset:'音效/天陨/群岛回声',在:{sec:29.96},peakDb:-13.7},
    {asset:'音效/block.stone.break.1',在:{sec:29.76},peakDb:-15},
    {asset:'音效/entity.generic.explode.4',在:{sec:30.31},peakDb:-16.5,速率:.69},
    {asset:'音效/天陨/天岛风铃',在:{sec:31.49},peakDb:-11.6},
    {asset:'音效/天陨/天际金雨',name:'云层回音',在:'sky',peakDb:-20.1,速率:1.25},
    {asset:'音效/天陨/浮岛崩散',在:{after:'sky',addSec:1.4},peakDb:-11.5},
    {asset:'音效/block.glass.break.1',在:{sec:33.5},peakDb:-16},
    {asset:'音效/天陨/天际金雨',name:'林海上空',在:'daybreak',peakDb:-18.8,速率:.88},
    {asset:'音效/天陨/晨光震地',在:{after:'daybreak',addSec:1.4},peakDb:-9.6},
    {asset:'音效/block.stone.break.4',在:{sec:36.94},peakDb:-16},
    {asset:'音效/天陨/日出微风',在:{sec:37.78},peakDb:-13.1,end:'out',fadeOutSec:.28},
  ],
});
