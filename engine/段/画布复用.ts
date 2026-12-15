import { createContext } from 'react';

// 下一次拼段换画布最早在哪个 Composition 帧。ThreeCanvas 自带的 Sequence 不换画布，不能凭 Sequence 判断。
export const NextCanvasFrame = createContext(Infinity);
