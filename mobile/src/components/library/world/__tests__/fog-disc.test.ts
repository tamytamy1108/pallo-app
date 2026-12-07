/**
 * 스터디 맵 구름 바다 안개 판 (영어 · 일본어): 캔버스가 아니라 픽셀로 만든 그림이어야 해요.
 * 아이폰 사파리(웹 GL)가 이 투명 그라데이션 캔버스를 텍스처로 올리면 무지개 노이즈로 깨졌어요 (2026-12-07 시뮬레이터 사파리로 확인).
 */
import * as THREE from 'three';

import { fogDiscTex } from '../scenes';

const alphaAt = (t: THREE.DataTexture, x: number, y: number) => {
  const { data, width } = t.image as { data: ArrayLike<number>; width: number };
  return data[(y * width + x) * 4 + 3] / 255;
};

describe('fogDiscTex', () => {
  const t = fogDiscTex();
  test('캔버스 없이 픽셀 그림 · 축소 단계 없이 · 가장자리 고정', () => {
    expect(t).toBeInstanceOf(THREE.DataTexture);
    expect(t.generateMipmaps).toBe(false);
    expect(t.minFilter).toBe(THREE.LinearFilter);
    expect(t.wrapS).toBe(THREE.ClampToEdgeWrapping);
  });
  test('예전 캔버스 그라데이션과 같은 값: 가운데 .95 → 70% 지점 .75 → 끝 0', () => {
    const N = (t.image as { width: number }).width, c = N / 2;
    expect(alphaAt(t, c, c)).toBeCloseTo(0.95, 1);
    // 반지름 20/256 + 70% 지점 (픽셀 가운데 +.5 기준)
    const r70 = Math.floor(c * (20 / 256 + 0.7 * (1 - 20 / 256)));
    expect(alphaAt(t, c + r70, c)).toBeCloseTo(0.75, 2);
    expect(alphaAt(t, 0, 0)).toBe(0);
    expect(alphaAt(t, N - 1, c)).toBeLessThan(0.05);
  });
});
