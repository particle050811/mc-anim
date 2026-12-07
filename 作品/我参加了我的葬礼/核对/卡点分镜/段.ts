// 核对-卡点分镜：挂上完整去杂音配乐的 17.64 秒 8 镜分镜卡点预览段，供用户在 anim studio 边看边听核对节拍、歌词与切镜节奏。
// 核对段的 场 必须写「核对」（不直接引 场/1-葬礼/时间线.ts 的 scene），共享同一套配乐网格与起止。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import { parseSongGrid, type SongMoment } from '@engine/段/歌网格.ts';
import { beatGrid, sentences, songDurSec } from '../../配乐/网格.ts';
import soundTable from './声音表.生成.ts';

const checkTimeline = defineSceneTimeline<'opening' | 'songEnd', SongMoment>({
  scene: '核对',
  resolveTime: parseSongGrid(beatGrid, sentences),
  duration: songDurSec,
  events: {
    opening: { 在: { sec: 0 }, basis: '去杂音配乐文件头' },
    songEnd: { 在: { sec: songDurSec }, basis: '去杂音配乐结尾（17.639 秒）' },
  },
  sound: [
    {
      asset: '配乐/我参加了我的葬礼-去杂音',
      name: '我参加了我的葬礼',
      在: 'opening',
      loudness: -16,
      fadeOutSec: 0.35,
    },
  ],
});

export default windowSeg(checkTimeline, {
  start: 'opening',
  end: 'songEnd',
  soundTable,
  name: '核对-卡点分镜',
});
