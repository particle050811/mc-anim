// 打戏几段自己的画面收在一起，场景.tsx 只挂这两个：FightExtras 画在画布里（三维，场景坐标），FightOverlays 盖在画布外面（二维）。各段写在自己的「-画面.tsx」里，这里不写内容。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import * as opening from './开头-画面.tsx';
import * as salvo from './对射-画面.tsx';
import * as circle from './红圈-画面.tsx';
import * as trio from './三柱-画面.tsx';
import * as bait from './诱饵-画面.tsx';
import * as draw from './抽刀-画面.tsx';
import * as ring from './六柱-画面.tsx';
import * as finale from './大招-画面.tsx';
import type { HallCut } from './殿内-共用.ts';

const parts = Object.entries({ opening, salvo, circle, trio, bait, draw, ring, finale });
export const FightExtras: React.FC<{ t: number; hall?: HallCut }> = ({ t, hall }) => <>{parts.map(([name, { Extra }]) => <Extra key={name} t={t} hall={hall} />)}</>;
export const FightOverlays: React.FC<{ t: number; rig: Cam }> = ({ t, rig }) => <>{parts.map(([name, { Overlay }]) => <Overlay key={name} t={t} rig={rig} />)}</>;
