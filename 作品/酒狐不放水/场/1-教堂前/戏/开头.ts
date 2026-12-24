// 歌的头两小句（0～2:2）：酒狐立在院子南沿的樱花雨里，女仆装，脸色阴沉；第二小句切到教堂里，亚波伦踩着躺倒的史蒂夫，听见动静往门外看；下一句她瞬移到门外半空。现在是占位：逐镜的时刻、站位、机位写在数据根 run/酒狐第三版/打戏分镜-定稿.md，做的人把这个文件整个换掉。
import { starts, toSalvo } from './交接.ts';
import { placeholder } from './占位.ts';
import type { Act } from './类型.ts';

export const opening: Act = placeholder('开头', starts.opening, starts.salvo, toSalvo, toSalvo);
