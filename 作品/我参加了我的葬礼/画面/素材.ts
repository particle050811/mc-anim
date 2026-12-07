// 全片 13 张 2K 路线 03（高光映画 3D MC 电影风）分层资产入口（由 资产表/画面.toml 登记，走 asset: 协议供 webpack 打包与指纹核算）。
import s1Bg from 'asset:画面/我参加了我的葬礼/s1-bg';
import s1Fg from 'asset:画面/我参加了我的葬礼/s1-fg';
import s2Bg from 'asset:画面/我参加了我的葬礼/s2-bg';
import s3Bg from 'asset:画面/我参加了我的葬礼/s3-bg';
import s3Fg from 'asset:画面/我参加了我的葬礼/s3-fg';
import s4Bg from 'asset:画面/我参加了我的葬礼/s4-bg';
import s4Baizhou from 'asset:画面/我参加了我的葬礼/s4-baizhou';
import s4Fg from 'asset:画面/我参加了我的葬礼/s4-fg';
import s5Bg from 'asset:画面/我参加了我的葬礼/s5-bg';
import s6Bg from 'asset:画面/我参加了我的葬礼/s6-bg';
import s7Bg from 'asset:画面/我参加了我的葬礼/s7-bg';
import s8Bg from 'asset:画面/我参加了我的葬礼/s8-bg';
import s8Fg from 'asset:画面/我参加了我的葬礼/s8-fg';

export const art = {
  s1Bg,
  /** 原版 MC 旁观者模式无头盔无身体半透明天穹星辉眼纯头颅，全片镜 1 / 镜 2 / 镜 4 / 镜 7 完全统一复用 */
  spectatorHead: s1Fg,
  s2Bg,
  s3Bg,
  s3Fg,
  s4Bg,
  /** 镜 4 左侧挥剑斩杀天穹的头号通缉犯白昼（附魔下界合金剑 + 雪白碎刘海遮眼 + 黑西装红领带） */
  s4Baizhou,
  s4Fg,
  s5Bg,
  s6Bg,
  s7Bg,
  s8Bg,
  s8Fg,
} as const;
