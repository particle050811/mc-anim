// 2-基地 的场时间线：结算。先是尖啸方尖碑激活，再起舞曲，跳完收尾。时长照上一部那支短舞（14.1 秒）。纯模块。
import { defineSceneTimeline } from '@engine/段/窗口段.ts';
import { danceEndSec, musicInSec } from '@库/角色/亚波伦/动作/忘情牛肉面时长.ts';

const danceAt = 2.6;
export default defineSceneTimeline({
  scene: '2-基地',
  duration: danceAt + danceEndSec,
  events: {
    shriek: { 在: { sec: 0 }, basis: '方尖碑激活' },
    dance: { 在: { sec: danceAt }, basis: '起跳，Agent 取的' },
    end: { 在: { sec: danceAt + danceEndSec }, basis: '舞跳完' },
  },
  sound: [
    { asset: '音效/block.sculk_shrieker.shriek.1', 在: { sec: 0.12 }, peakDb: -9, name: '尖啸' },
    // 舞曲文件头 0.24 秒是起拍前的空，提前放，第一拍正好落在起跳上
    { asset: '配乐/结算舞/DreamFunk忘情牛肉面', 在: { sec: danceAt - musicInSec }, loudness: -16, name: '结算曲' },
  ],
  gainAutomation: [{ target: { names: ['结算曲'] }, points: [{ 在: { sec: danceAt + danceEndSec - 1.4 }, db: 0 }, { 在: { sec: danceAt + danceEndSec }, db: -Infinity, curve: 'equalPowerOut' }] }],
});
