// 7-世界斩：分镜 7-01 起，整个维度劈成两半，断面盖着星空，很久以后褪掉。场地和人在 场/1-教堂前/场景.tsx，劈开以后的世界只有这一段用得上，从这里递给它。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { Outside } from '../../场/1-教堂前/劈开/大全景.tsx';
import { petals, rubbleCarry, SplitWorld } from '../../场/1-教堂前/劈开/裂开的世界.tsx';
import { ChurchFight, type TornWorld } from '../../场/1-教堂前/场景.tsx';
import { Extra, Overlay } from '../../场/1-教堂前/戏/世界斩-画面.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const world: TornWorld = { Outside, SplitWorld, rubbleCarry, petals, Extra, Overlay };
const Picture = () => <ChurchFight t={useSeg(seg).sceneSec} world={world} />;
export default definePicture(seg, soundUrl, Picture);
