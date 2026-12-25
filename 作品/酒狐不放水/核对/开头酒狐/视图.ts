// 开头第一镜酒狐几版并排看：甲、乙、丙、丁依次，每版从这一镜的头放到切进教堂以后半秒，歌跟着重放。纯数据，段.ts 也读。
import { cue } from '../../场/1-教堂前/戏/开头-走位.ts';
import { foxTakes } from '../../场/1-教堂前/戏/开头-酒狐.ts';
import type { FoxTake } from '../../场/1-教堂前/戏/开头-酒狐-共用.ts';

export const takes: readonly FoxTake[] = [foxTakes.walkUp, foxTakes.passBy, foxTakes.akimbo, foxTakes.pushIn];
/** 一版放多久：对齐到整帧，切镜落在和正片同一帧 */
export const each = Math.round((cue.hall + 0.5) * 60) / 60;
/** 段里的秒 → 第几版、那一版的场内秒 */
export const placed = (sec: number) => { const i = Math.min(takes.length - 1, Math.floor(sec / each + 1e-6)); return { i, t: Math.max(0, sec - i * each) }; };
