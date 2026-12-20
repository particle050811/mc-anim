// Photon 大气的 React 组件（<Atmosphere />、<CloudOnlyAtmosphere />）：散射表、云噪声与写入槽共用 `天/资源.ts`，散射与状态共用 `大气.ts`。
// 许可同 大气.ts（Photon Shaders License Agreement，全文见 engine/light/大气/Photon-LICENSE.txt）。
import { useThree } from '@react-three/fiber';
import React, { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender } from 'remotion';
import { useWriter } from '../core/写入者.ts';
import { terrainPending } from '../core/地形等待.ts';
import { applyAtmosphere, applyCloudOnly, atmoSwitchOff, atmosphere, disableAtmosphere } from './大气.ts';
import { atmoLutNow, atmosphereSlot, cloudTexturesNow, loadAtmoLut, loadCloudTextures } from './天/资源.ts';

// 放进画布里打开：sun = 场景坐标指向太阳；far = 地形远端（米，边界雾在这里融进天色）。卸载时关
export const Atmosphere: React.FC<{ sun: [number, number, number]; far: number; enabled?: boolean }> = ({ sun, far, enabled = true }) => {
  useWriter(atmosphereSlot, disableAtmosphere);
  atmosphere.cloudsOnly = false;
  atmosphere.cloudLight = null;
  const gl = useThree((s) => s.gl);
  const advance = useThree((s) => s.advance);
  const [data, setData] = useState(cloudTexturesNow() && atmoLutNow());
  const [release] = useState(() => {
    if (cloudTexturesNow() && atmoLutNow()) return () => {};
    const handle = delayRender('大气散射表和云的噪声');
    let done = false;
    return () => {
      if (!done) continueRender(handle);
      done = true;
    };
  });
  useEffect(() => {
    if (!data)
      Promise.all([loadAtmoLut(), loadCloudTextures()]).then(
        ([l, c]) => {
          atmosphere.clouds = c;
          setData(l);
        },
        (e) => cancelRender(e),
      );
  }, [data]);
  if (data) {
    atmosphere.clouds ??= cloudTexturesNow();
    applyAtmosphere(data, sun, far);
  }
  // 地下保留已经认可的大气后期时仍需准备散射表，但场景本身继续用地下雾。
  if (!enabled) atmoSwitchOff();
  useEffect(() => {
    if (!data) return;
    if (!terrainPending(gl)) advance(performance.now());
    release();
  }, [data, gl, advance, release]);
  return null;
};

// 只开 Photon 的云（暮色森林，用户 10-15 定「Photon 云 + 暮色光照」）：天、雾、灯都还是那个世界自己的（atmoP 不开，材质的雾、穹顶不换），
// 云远处融进的天色图按 skyAt（场景坐标的方向 → 线性颜色）展开，日光 light、天光 ambient 是线性颜色。key：天色、光变了就换一个（同一个 key 只展开一次）
export const CloudOnlyAtmosphere: React.FC<{ sun: [number, number, number]; skyAt: (d: number[]) => number[]; light: number[]; ambient: number[]; skyKey: string }> = ({ sun, skyAt, light, ambient, skyKey }) => {
  useWriter(atmosphereSlot, disableAtmosphere);
  const gl = useThree((s) => s.gl);
  const advance = useThree((s) => s.advance);
  const [ready, setReady] = useState(cloudTexturesNow() !== null);
  const [release] = useState(() => {
    if (cloudTexturesNow()) return () => {};
    const handle = delayRender('云的噪声');
    let done = false;
    return () => {
      if (!done) continueRender(handle);
      done = true;
    };
  });
  useEffect(() => {
    if (!ready)
      loadCloudTextures().then(
        (c) => {
          atmosphere.clouds = c;
          setReady(true);
        },
        (e) => cancelRender(e),
      );
  }, [ready]);
  if (ready) atmosphere.clouds ??= cloudTexturesNow();
  applyCloudOnly({ sun, skyAt, light, ambient, skyKey });
  useEffect(() => {
    if (!ready) return;
    if (!terrainPending(gl)) advance(performance.now());
    release();
  }, [ready, gl, advance, release]);
  return null;
};
