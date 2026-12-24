// 抽刀那一段自己的画面：裂缝、甩出去的面具、刀上的光，都在 双刀-抽刀-画面.tsx，这里按整场的钟递给它。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import { actionSec, foxStateAt } from '../全场.ts';
import { scene } from './抽刀.ts';
import { DrawExtra } from './双刀-抽刀-画面.tsx';

const stateAt = (x: number) => foxStateAt(actionSec(x)), { start, dash } = scene.when;
export const Extra: React.FC<{ t: number }> = ({ t }) => (t < start || t > dash + 1 ? null : <DrawExtra t={t} scene={scene} stateAt={stateAt} />);
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
