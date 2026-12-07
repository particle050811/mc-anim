// 全片主时间线（8 小节 / 17.64 秒，严格对齐《我参加了我的葬礼》109.09 BPM 4/4 拍网格）。纯模块。
// 每镜占 1 个整小节（2.20 秒），切点全部落在强拍下拍，并附跨段共享配乐轨，保证所有正片段与核对段同轴同步。
import { defineSceneTimeline } from '@engine/段/窗口段.ts';
import { parseSongGrid, type SongMoment } from '@engine/段/歌网格.ts';
import { beatGrid, sentences, songDurSec } from '../../配乐/网格.ts';

export type ShotPlanItem = {
  id: number;
  bar: number;
  title: string;
  lyric: string;
  camera: string;
  transitionIn: string;
  moodColor: string;
  accentColor: string;
  summary: string;
};

/** 8 镜分镜摘要（供核对-卡点分镜预览段与分镜核对共用，正文细化见 分镜.md） */
export const shotPlan: readonly ShotPlanItem[] = [
  {
    id: 1,
    bar: 0,
    title: '镜 1 · 旁观者降临葬礼',
    lyric: '我参加了我的葬礼',
    camera: '高空俯冲缓推 (Crane-Down + Dolly-In) + 灵体微浮',
    transitionIn: '0.15s 暗场淡入 + 细雨星尘',
    moodColor: '#1b2636',
    accentColor: '#72d5ff',
    summary: '无头盔无身体的半透明旁观者天穹纯头颅悬于细雨天空陵园上空，俯瞰前景晶棺主墓室、刹、史蒂炮夫与列队战友',
  },
  {
    id: 2,
    bar: 1,
    title: '镜 2 · 凝视自己的躯体',
    lyric: '我凝视着我的身体',
    camera: '无缝下摇俯拍 (Match-Tilt) + 纯头颅旁观者沿月光雨束漂近凝视',
    transitionIn: '沿视线垂直下摇无缝接镜',
    moodColor: '#151c29',
    accentColor: '#9b7bff',
    summary: '无手可触的半透明天穹纯头颅漂近主墓室石台，无声凝视穿附魔合金甲、手捧蓝兰花安眠的自己与一旁重锤头盔',
  },
  {
    id: 3,
    bar: 2,
    title: '镜 3 · 静谧长眠特写',
    lyric: '他静静地躺在那里',
    camera: '贴地极缓横移推镜 (Slow Tracking) + 浅景深花瓣',
    transitionIn: '前景蓝兰花虚化滑移接镜',
    moodColor: '#1e2833',
    accentColor: '#6bb8d6',
    summary: '极近景扫过黑金衣袖与轻捧蓝兰花的细手、将熄附魔重锤与裂纹钻石头盔，远处浮空城沉寂雨雾云端',
  },
  {
    id: 4,
    bar: 3,
    title: '镜 4 · 战败闪回与小红人',
    lyric: '像说一切都毫无意义',
    camera: '强拍红闪急拉 (Crimson Slash Snap) + 子弹时间悬浮碎片',
    transitionIn: '极限模式红闪横斩 (Damage-Tick Flash)',
    moodColor: '#2d111a',
    accentColor: '#ff3b5c',
    summary: '闪回东区大桥终战：原版 Alex 女性天穹红闪双持附魔重锤紫斩、东区人数 40→0，无盔纯头颅旁观者缓缓浮起',
  },
  {
    id: 5,
    bar: 4,
    title: '镜 5 · 窗外日光与史蒂炮夫展翼',
    lyric: '窗外有孩童在嬉戏',
    camera: '穿窗顺滑推镜 (Dolly-Through Window) + 暖金丁达尔光',
    transitionIn: '白光云雾柔和擦除 (Cloud-Light Wipe)',
    moodColor: '#3a3220',
    accentColor: '#ffd166',
    summary: '透过方窗望向暖阳绿坡：曾被天穹救下的史蒂炮夫戴钻石头盔背鞘翅迎风展翼、笑对晴空',
  },
  {
    id: 6,
    bar: 5,
    title: '镜 6 · 同机位宿命与墓园史蒂炮夫',
    lyric: '他多年后也会在这里',
    camera: '同构图定轴微推 + 暖金到冷青灰光影扫描',
    transitionIn: '同构图斜向时光叠化 (Match-Cut Time-Lapse)',
    moodColor: '#1f2933',
    accentColor: '#8ecae6',
    summary: '机位不动，展翼欢笑的史蒂炮夫原地褪去笑意、身披战痕垂落鞘翅，立于漫山新碑与蓝兰花前',
  },
  {
    id: 7,
    bar: 6,
    title: '镜 7 · 隔云相望与孤魂消散',
    lyric: '会不会有人能记得',
    camera: '长距离连续升镜 (Crane-Up) + 轻微绕拍',
    transitionIn: '从蓝兰花与史蒂炮夫仰望的背影升穿云层',
    moodColor: '#171c32',
    accentColor: '#b388ff',
    summary: '升至高空回到仰望星空的半透明天穹纯头颅：俯别下方云隙中远去的天空陵园，化作像素星尘缓缓消散',
  },
  {
    id: 8,
    bar: 7,
    title: '镜 8 · 樱花云海终章回环',
    lyric: '终点前风景多么靓丽',
    camera: '逆光破云慢拉全景 (Golden Flare Pull-Back) + 满屏樱雨',
    transitionIn: '金色逆光破云绽放 (Golden Lens Bloom)',
    moodColor: '#382436',
    accentColor: '#ff9ebb',
    summary: '回到三年前樱花悬崖：戴钻石头盔、背灰鞘翅、穿附魔下界合金甲的星辉眼原版 Alex 女性天穹温柔回眸，微笑定格',
  },
];

/** 全片含末尾 0.96 秒静默樱花余韵的总时长（秒） */
export const filmDurSec = 18.6;

export default defineSceneTimeline<
  | 'opening'
  | 'shot1'
  | 'shot2'
  | 'shot3'
  | 'shot4'
  | 'shot5'
  | 'shot6'
  | 'shot7'
  | 'shot8'
  | 'songEnd'
  | 'codaEnd',
  SongMoment
>({
  scene: '1-葬礼',
  resolveTime: parseSongGrid(beatGrid, sentences),
  duration: filmDurSec,
  events: {
    opening: { 在: { sec: 0 }, basis: '音频文件头（去杂音后距第 0 拍 35ms）' },
    shot1: { 在: { measure: 0 }, basis: '第 0 小节下拍：我参加了我的葬礼' },
    shot2: { 在: { measure: 1 }, basis: '第 1 小节下拍：我凝视着我的身体' },
    shot3: { 在: { measure: 2 }, basis: '第 2 小节下拍：他静静地躺在那里' },
    shot4: { 在: { measure: 3 }, basis: '第 3 小节下拍：像说一切都毫无意义（红闪闪回）' },
    shot5: { 在: { measure: 4 }, basis: '第 4 小节下拍：窗外有孩童在嬉戏（暖阳穿窗史蒂炮夫）' },
    shot6: { 在: { measure: 5 }, basis: '第 5 小节下拍：他多年后也会在这里（同构图时光叠化）' },
    shot7: { 在: { measure: 6 }, basis: '第 6 小节下拍：会不会有人能记得（升空消散）' },
    shot8: { 在: { measure: 7 }, basis: '第 7 小节下拍：终点前风景多么靓丽（三年前樱花云海）' },
    songEnd: { 在: { sec: songDurSec }, basis: '去杂音歌曲结尾（第 8 小节尾，17.639 秒）' },
    codaEnd: { 在: { sec: filmDurSec }, basis: '歌曲淡出后留 0.96 秒无声樱花雨余韵，柔和渐黑收尾' },
  },
  sound: [
    {
      asset: '配乐/我参加了我的葬礼-去杂音',
      name: '我参加了我的葬礼',
      在: 'opening',
      loudness: -16,
      fadeOutSec: 0.25,
    },
  ],
});
