// 核对-基地：酒狐的基地各处看一眼，机房、祭坛、屋舍、湖面都在。一秒一个机位（视图.ts），没有声音。
import { checkSeg } from '@engine/段/核对段.ts';
import { aspect, views } from './视图.ts';

export default checkSeg({ sec: views.length, aspect });
