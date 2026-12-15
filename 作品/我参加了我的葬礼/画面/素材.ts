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

// 分镜按需读取，避免开场就展开其余镜头的整张底图。每张图的同步地址由打包模块缓存。
export const art = {
  get s1Bg() { return s1Bg; },
  /** 原版 MC 旁观者模式无头盔无身体半透明天穹星辉眼纯头颅，全片镜 1 / 镜 2 / 镜 4 / 镜 7 完全统一复用 */
  get spectatorHead() { return s1Fg; },
  get s2Bg() { return s2Bg; },
  get s3Bg() { return s3Bg; },
  get s3Fg() { return s3Fg; },
  get s4Bg() { return s4Bg; },
  /** 镜 4 左侧挥剑斩杀天穹的头号通缉犯白昼（附魔下界合金剑 + 雪白碎刘海遮眼 + 黑西装红领带） */
  get s4Baizhou() { return s4Baizhou; },
  get s4Fg() { return s4Fg; },
  get s5Bg() { return s5Bg; },
  get s6Bg() { return s6Bg; },
  get s7Bg() { return s7Bg; },
  get s8Bg() { return s8Bg; },
  get s8Fg() { return s8Fg; },
} as const;
