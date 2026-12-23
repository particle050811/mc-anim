// 左手举着的 AE2 无线终端：物品贴图立在手心，屏幕朝着她的脸。单位是模型像素，挂在 LeftHandLocator 上。
import React from 'react';
import handheldPng from 'asset:贴图/界面/AE终端/wireless_crafting_terminal';
import { ItemPlate } from './物品片.tsx';

export const HandTerminal: React.FC = () => <group position={[0, -1.5, -3.2]} rotation={[-0.5, 0, 0]}><ItemPlate file={handheldPng} size={9} /></group>;
