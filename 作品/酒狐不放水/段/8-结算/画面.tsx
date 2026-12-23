// 8-结算：分镜 8-01、8-02，尖啸方尖碑、活埋的亚波伦、酒狐跳舞。画面在 场/2-基地/结算.tsx，这里只给秒。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { Settlement } from '../../场/2-基地/结算.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Picture = () => <Settlement t={useSeg(seg).sceneSec} />;
export default definePicture(seg, soundUrl, Picture);
