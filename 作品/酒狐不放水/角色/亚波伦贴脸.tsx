// 亚波伦脸上另画的那几小片（亚波伦脸型.ts）：换嘴型、瞪大眼，挂在头的骨骼上；眼珠上一层自己亮的紫，跟着眼珠转。平时那条线、平时的眼白和睫毛照模型自己的，不画。
import React from 'react';
import * as THREE from 'three';
import { wideOf, type HerFacePose, type HerMouth } from './亚波伦表情.ts';
import { eyeRim, eyeWhite, faceCell, irisGlow, mouthArt, mouthCenter, toonEye, toonIris, toonRim, wideEye, type FaceArt } from './亚波伦脸型.ts';

// 和脸一样受光、受影子，帽檐的阴影里不会亮出来一块。眼白和牙自己再亮一点：红光底下它们和皮肤分不开，近黑那一小节也要看得见
const lit = (emissive: string, emissiveIntensity: number) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive, emissiveIntensity });
/** Q 版眼珠和她平时的眼珠一样自己亮（模型里的 ysmGlow 骨骼） */
const iris = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const skin = lit('#000000', 0), white = lit('#c6c4da', 0.42), tooth = lit('#b4c0dc', 0.62), ivory = lit('#000000', 0);
// 红光、紫光底下牙和脸都被染成一个色：底色乘到 1 以上，明度才差得出 6 左右；平光下是 (249, 233, 217)，不到纯白
ivory.color.setScalar(1.6);
/** 头的骨骼坐标：X 往她右手边、正面 −Z，单位像素。at 给一格的角摆在脸上哪儿（离正中往她右边、往上几像素） */
const build = ({ wide, high, at }: FaceArt, put: (x: number, y: number) => readonly [number, number, number]) => {
  const position: number[] = [], color: number[] = [], normal: number[] = [], index: number[] = [], paint = new THREE.Color();
  for (let row = 0; row < high; row++) for (let col = 0; col < wide; col++) {
    const hex = at(col, row);
    if (hex === null) continue;
    const right = (wide / 2 - col) * faceCell, left = right - faceCell, top = (high / 2 - row) * faceCell, bottom = top - faceCell, base = position.length / 3;
    position.push(...put(right, top), ...put(left, top), ...put(left, bottom), ...put(right, bottom));
    paint.setHex(hex);
    for (let i = 0; i < 4; i++) { color.push(paint.r, paint.g, paint.b); normal.push(0, 0, -1); }
    index.push(base, base + 3, base + 2, base, base + 2, base + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
};
const [mouthX, mouthY, mouthZ] = mouthCenter, [eyeX, eyeY, eyeZ] = wideEye.center;
type Piece = { geometry: THREE.BufferGeometry; material: THREE.Material };
const mouths = Object.fromEntries(Object.entries(mouthArt).map(([name, art]): [string, Piece[]] => {
  const put = (x: number, y: number) => [mouthX + x, mouthY + y - art.drop * faceCell, mouthZ] as const;
  return [name, [{ geometry: build(art, put), material: skin }, ...(art.teeth ? [{ geometry: build({ ...art, at: art.teeth }, put), material: art.matte ? ivory : tooth }] : [])]];
})) as Record<Exclude<HerMouth, 'line'>, Piece[]>;
/** 眼的两片：高低以眼睛正中为 0，好绕着正中睁开。side 1 是右眼、−1 是左眼 */
const eyeOn = (side: 1 | -1) => (x: number, y: number): readonly [number, number, number] => { const across = eyeX + side * x; return [side * across, y, eyeZ + Math.max(0, across - wideEye.bend) * wideEye.slope]; };
const eyes = ([1, -1] as const).flatMap((side): Piece[] => [{ geometry: build(eyeRim, eyeOn(side)), material: skin }, { geometry: build(eyeWhite, eyeOn(side)), material: white }]);
/** Q 版的眼：外侧那截跟着脸往后拐。画面里左右对称，左眼照右眼翻过来画 */
const toonEyes = ([1, -1] as const).flatMap((side): Piece[] => {
  const [cx, cy, cz] = toonEye.center, facing = (art: FaceArt): FaceArt => (side > 0 ? art : { ...art, at: (col, row) => art.at(art.wide - 1 - col, row) });
  const put = (x: number, y: number) => { const across = side * cx + mouthX + x; return [across, cy + y, cz + Math.max(0, Math.abs(across) - toonEye.bend) * toonEye.slope] as const; };
  return [{ geometry: build(facing(toonRim), put), material: skin }, { geometry: build(facing(toonIris), put), material: iris }];
});

/** 眼珠上的亮：一个椭圆，按底下的颜色翻倍地加（不是盖一层紫，瞳孔不会发灰） */
const glowing = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...irisGlow.gain, THREE.SRGBColorSpace), blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const irisOn = ([x, y]: readonly [number, number]) => <mesh position={[x, y, irisGlow.z]} scale={[...irisGlow.half, 1]} geometry={disc} material={glowing} />;
const disc = new THREE.CircleGeometry(1, 28), irises = { ysmGlowRightEyesBase: irisOn(irisGlow.R), ysmGlowLeftEyesBase: irisOn(irisGlow.L) };

/** 挂到骨骼上的东西，摊给 <GirlYaBoLun attach /> */
export const faceAttach = ({ mouth, lid, toon }: Pick<HerFacePose, 'mouth' | 'lid' | 'toon'>): Record<string, React.ReactNode> => {
  const wide = toon ? 0 : wideOf({ lid });
  if (mouth === 'line' && !wide && !toon) return irises;
  return {
    ...irises,
    Head: (
      <>
        {mouth !== 'line' && mouths[mouth].map((m, i) => <mesh key={i} {...m} receiveShadow />)}
        {toon && toonEyes.map((e, i) => <mesh key={i} {...e} receiveShadow />)}
        {wide > 0 && <group position={[0, eyeY, 0]} scale={[1, 0.72 + 0.28 * wide, 1]}>{eyes.map((e, i) => <mesh key={i} {...e} receiveShadow />)}</group>}
      </>
    ),
  };
};
