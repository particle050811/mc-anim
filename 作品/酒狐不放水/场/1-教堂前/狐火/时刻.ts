// 狐火跑单几时演到哪（纯数据），画面和音效都从这里取。时间是歌里的秒。
import { barAt as b } from '../../../配乐/雨爱.ts';

export const beat = 0.42612;
export const cue = {
  /** 「开始」按下去；镜头这时候正好扎满屏幕，三维换成像素 */
  press: b(20, 2), leap: b(20, 2.12),
  /** 合成树从正中长出来，长满，狐狸跳进去 */
  star: b(21), full: b(21, 1.05), dive: b(21, 3.42),
  hunt: b(21, 3.75), unfurl: b(24), curl: b(24, 1.7), catalyst: b(24, 3), fall: b(24, 3.45),
  forge: b(25), table: b(26), gather: b(28, 1.4), run: b(28, 2.4), jump: b(29, 1.5), melt: b(29, 2.3), shaped: b(29, 3.3), blade: b(30),
  /** 像素世界一块块化成花瓣，露出教堂前 */
  crumble: b(30, 0.9), gone: b(30, 1.7), caught: b(30, 2.7), end: b(31),
} as const;
/** 第 i 样（从 0 数）叼到嘴里的那一刻，一拍一样 */
export const biteAt = (i: number) => b(22, i + 1);
