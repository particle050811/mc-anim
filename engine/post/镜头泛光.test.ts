import { expect, it } from 'vitest';
import * as T from 'three';
import { createLensPipeline } from './镜头泛光.tsx';

it('4K 泛光按物理像素分配，场景保留四倍多采样；两种光学路径下一个画面都回到原场景缓冲', () => {
  const gl = {
    getPixelRatio: () => 3,
    getDrawingBufferSize: (size: T.Vector2) => size.set(3840, 2160),
  } as T.WebGLRenderer;
  for (const enabled of [false, true]) for (const legacy of [false, true]) {
    const { composer, bloom, output, lens } = createLensPipeline(gl, new T.Scene(), new T.PerspectiveCamera(), enabled, legacy);
    try {
      expect(composer.readBuffer).toMatchObject({ width: 3840, height: 2160, samples: 4, depthBuffer: true });
      expect(!!composer.readBuffer.depthTexture).toBe(enabled);
      expect(composer.writeBuffer).toMatchObject({ samples: 0, depthBuffer: false, depthTexture: null });
      expect(bloom.renderTargetBright.width).toBe(legacy ? 5760 : 1920);
      expect(bloom.renderTargetBright.height).toBe(legacy ? 3240 : 1080);
      expect(composer.passes.filter(p => p.needsSwap).length % 2).toBe(0);
    } finally {
      lens?.pass.dispose();
      bloom.dispose();
      output.dispose();
      composer.dispose();
    }
  }
});
