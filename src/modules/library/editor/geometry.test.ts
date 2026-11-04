import { describe, expect, it } from 'vitest';
import {
  clampCrop,
  cropForAspect,
  cropWithAspect,
  cssFilter,
  editSummary,
  fullCrop,
  humanSize,
  orientedSize,
  outputSize,
  scaledSize,
  type CropRect,
} from './geometry';

const bounds = { w: 400, h: 300 };

describe('orientedSize', () => {
  it('90/270 交换宽高，0/180 不变', () => {
    expect(orientedSize(bounds, 0)).toEqual({ w: 400, h: 300 });
    expect(orientedSize(bounds, 90)).toEqual({ w: 300, h: 400 });
    expect(orientedSize(bounds, 180)).toEqual({ w: 400, h: 300 });
    expect(orientedSize(bounds, 270)).toEqual({ w: 300, h: 400 });
  });
});

describe('clampCrop', () => {
  it('超界位移被夹回，宽高取整', () => {
    expect(clampCrop({ x: 380, y: 290, w: 99.6, h: 50.2 }, bounds)).toEqual({
      x: 300,
      y: 250,
      w: 100,
      h: 50,
    });
  });

  it('宽高下限 1px，不为 0 或负', () => {
    expect(clampCrop({ x: 10, y: 10, w: 0, h: -5 }, bounds)).toEqual({ x: 10, y: 10, w: 1, h: 1 });
  });

  it('负位移回到 0', () => {
    expect(clampCrop({ x: -20, y: -8, w: 50, h: 50 }, bounds)).toEqual({
      x: 0,
      y: 0,
      w: 50,
      h: 50,
    });
  });
});

describe('cropForAspect', () => {
  it('1:1 在横向画布内取居中正方形', () => {
    expect(cropForAspect(1, bounds)).toEqual({ x: 50, y: 0, w: 300, h: 300 });
  });

  it('2:1 受宽度限制时按比例收窄高度并居中', () => {
    expect(cropForAspect(2, bounds)).toEqual({ x: 0, y: 50, w: 400, h: 200 });
  });

  it('16:9 居中且不超出边界', () => {
    const crop = cropForAspect(16 / 9, bounds);
    expect(crop.w).toBe(400);
    expect(crop.h).toBe(225);
    expect(crop.y).toBe(38);
  });
});

describe('cropWithAspect', () => {
  it('保持比例且夹回边界', () => {
    const crop = cropWithAspect({ x: 300, y: 0, w: 200, h: 200 }, 1, bounds);
    expect(crop.w).toBe(crop.h);
    expect(crop.x + crop.w).toBeLessThanOrEqual(bounds.w);
  });

  it('自由比例时等价于 clampCrop', () => {
    expect(cropWithAspect({ x: 390, y: 0, w: 50, h: 30 }, null, bounds)).toEqual(
      clampCrop({ x: 390, y: 0, w: 50, h: 30 }, bounds),
    );
  });
});

describe('outputSize / scaledSize', () => {
  const crop: CropRect = { x: 10, y: 20, w: 256, h: 128 };

  it('无缩放时等于裁切尺寸', () => {
    expect(outputSize(crop, null)).toEqual({ w: 256, h: 128 });
  });

  it('2× 整数放大（像素风场景）', () => {
    expect(scaledSize(crop, 2)).toEqual({ w: 512, h: 256 });
  });

  it('0.5× 缩小取整，下限 1px', () => {
    expect(scaledSize({ x: 0, y: 0, w: 3, h: 1 }, 0.5)).toEqual({ w: 2, h: 1 });
  });
});

describe('cssFilter', () => {
  it('全 100 返回 none', () => {
    expect(cssFilter({ brightness: 100, contrast: 100, saturate: 100 })).toBe('none');
  });

  it('只输出被改动的那几项', () => {
    expect(cssFilter({ brightness: 110, contrast: 100, saturate: 80 })).toBe(
      'brightness(110%) saturate(80%)',
    );
  });
});

describe('editSummary', () => {
  const base = {
    crop: fullCrop(bounds),
    oriented: bounds,
    rotation: 0 as const,
    flipH: false,
    flipV: false,
    out: { w: 400, h: 300 },
    scaleMode: 'bilinear' as const,
    filter: { brightness: 100, contrast: 100, saturate: 100 },
  };

  it('未改动写明原样导出', () => {
    expect(editSummary(base)).toBe('原样导出');
  });

  it('逐项列出实际发生的操作', () => {
    expect(
      editSummary({
        ...base,
        crop: { x: 0, y: 0, w: 200, h: 200 },
        rotation: 90,
        flipH: true,
        out: { w: 400, h: 400 },
        scaleMode: 'nearest',
        filter: { brightness: 110, contrast: 100, saturate: 100 },
      }),
    ).toBe('裁切 200×200 · 旋转 90° · 水平翻转 · 缩放 400×400（最近邻） · 滤镜 brightness(110%)');
  });
});

describe('humanSize', () => {
  it('B / KB / MB 三档', () => {
    expect(humanSize(512)).toBe('512 B');
    expect(humanSize(2048)).toBe('2.0 KB');
    expect(humanSize(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});
