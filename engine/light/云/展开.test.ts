// 默认三层 + 精确档要和 engine/light/大气/云.ts 写死的数一样（PC_CU_R 900、PC_AC_R 3200、PC_CI_R 6000，积云厚 1200、高低差 2400，步数 160/80/480）：
// 回忆这几段换到云组件时逐像素不变靠的就是这个
import { describe, expect, it } from 'vitest';
import { expandCloud, layerValues } from './展开.ts';
import { cloudSpaceMult, defaultLayers, photonCloudWind, photonWindOffsets, photonWindToScene } from './配置.ts';
import { cloudPanoramaFragment, cloudShadowParts, sceneCloudFragment } from './着色器.ts';

describe('云组件展开', () => {
  it('默认三层、精确档同旧版常数', () => {
    const e = expandCloud({ quality: '精确' }, -230);
    expect(e.layers.map((l) => [l.algorithm, l.R, l.T])).toEqual([
      ['Photon积云', 900, 1200],
      ['Photon高积云', 3200, 480],
      ['Photon卷云', 6000, 1500],
    ]);
    const cu = e.layers[0]!;
    expect([cu.BH, cu.shellHeight, cu.smooth]).toEqual([2400, 2400, false]);
    expect(cu.step).toMatchObject({ mainHeight: 160, mainDepth: 80, 最多: 480, 光: 6, scatterSteps: 8 });
    expect(e.layers[1]!.step).toMatchObject({ mainHeight: 48, mainDepth: 24, 最多: 48, 光: 4 });
  });

  it('层按云底从低到高排，没做的算法报错', () => {
    const e = expandCloud({ layers: [{ algorithm: 'Photon卷云', bottomHeight: 2000 }, { algorithm: 'Photon积云', bottomHeight: 70 }] }, 0);
    expect(e.layers.map((l) => l.algorithm)).toEqual(['Photon积云', 'Photon卷云']);
    expect(() => expandCloud({ layers: [{ algorithm: '叠片', bottomHeight: 100 }] }, 0)).toThrow(/还没做/);
  });

  it('Photon 默认风速换算与 3D 场景/全景/云影着色器生成一致', () => {
    const winds = [photonCloudWind.cumulus, photonCloudWind.altocumulus, photonCloudWind.cirrus].map(photonWindToScene);
    const layers = defaultLayers(0).map((l, i) => ({ ...l, wind: winds[i]! }));
    const e = expandCloud({ layers, quality: '快' }, 0);
    const vals = layerValues(e, 0.5, 12.5, () => [1, 1, 1]);
    const expected = photonWindOffsets(12.5);
    for (const [k, idx] of [['pcCu0Wind', 0], ['pcAc1Wind', 1], ['pcCi2Wind', 2]] as const) {
      const got = vals[k] as readonly number[];
      expect(got[0]).toBeCloseTo(expected[idx]![0]!, 6);
      expect(got[1]).toBeCloseTo(expected[idx]![1]!, 6);
    }
    const sceneFs = sceneCloudFragment(e.layers, cloudSpaceMult, 'Bayer', true, 'fallback');
    expect(sceneFs).toContain('/* PC_BAKE_SPLIT */');
    expect(sceneFs).toContain('abs(p.x) < 23800.0');
    expect(sceneFs).toContain('pcCu0Wind');
    expect(sceneFs).toContain('out highp vec4 oDep');
    const panoFs = cloudPanoramaFragment(e.layers, cloudSpaceMult);
    expect(panoFs).toContain('uGate');
    expect(panoFs).not.toContain('tSunBake');
    const shadow = cloudShadowParts(e.layers, cloudSpaceMult);
    expect(shadow.commonGlsl).toContain('uniform float pcSeaY;');
    expect(shadow.shadowGlsl).toContain('float pcCloudShadow(');
  });
});
