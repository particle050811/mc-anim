import { createContext } from 'react';

// 拼段的各截会换画布。ThreeCanvas 在单镜头里也自带 Sequence，不能凭 Sequence 判断是否要跨画布留网格。
export const RetainTerrainContext = createContext(false);
