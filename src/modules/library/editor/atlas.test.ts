import { describe, expect, it } from 'vitest';
import { buildSpritesheet, itemsFromNames, layoutAtlas, layoutGrid, layoutMaxRects } from './atlas';

const items = [
  { name: 'idle_0', w: 32, h: 32 },
  { name: 'idle_1', w: 32, h: 32 },
  { name: 'run_0', w: 48, h: 32 },
];

describe('itemsFromNames', () => {
  it('去扩展名并保留顺序，重名追加序号', () => {
    const result = itemsFromNames(
      ['a.png', 'a.png', 'b.webp'],
      [
        { w: 10, h: 10 },
        { w: 20, h: 20 },
        { w: 30, h: 30 },
      ],
    );
    expect(result.map((r) => r.name)).toEqual(['a', 'a-2', 'b']);
    expect(result[1].w).toBe(20);
  });
});

describe('layoutGrid', () => {
  it('行优先布局，单元格取最大帧尺寸', () => {
    const layout = layoutGrid(items, 0, 2048);
    // 3 帧 → 2 列 2 行，单元格 48×32
    expect(layout.width).toBe(96);
    expect(layout.height).toBe(64);
    expect(layout.placements.map((p) => [p.name, p.x, p.y])).toEqual([
      ['idle_0', 0, 0],
      ['idle_1', 48, 0],
      ['run_0', 0, 32],
    ]);
  });

  it('padding 同时用于间距与边缘', () => {
    const layout = layoutGrid(items, 2, 2048);
    expect(layout.placements[0]).toMatchObject({ x: 2, y: 2 });
    // 宽度 = 列数 × (格宽 + 间距) + 间距
    expect(layout.width).toBe(2 * (48 + 2) + 2);
  });

  it('超过单图上限时报错而不是静默超界', () => {
    expect(() => layoutGrid(items, 0, 64)).toThrow(/超过单图上限/);
  });
});

describe('layoutMaxRects', () => {
  it('紧凑放置且互不重叠，尺寸不超上限', () => {
    const layout = layoutMaxRects(items, 2, 2048);
    expect(layout.placements).toHaveLength(3);
    for (const p of layout.placements) {
      expect(p.x + p.w).toBeLessThanOrEqual(layout.width);
      expect(p.y + p.h).toBeLessThanOrEqual(layout.height);
    }
    // 两两不重叠
    const rects = layout.placements;
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i];
        const b = rects[j];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
    }
  });

  it('帧名随矩形带出，不丢映射', () => {
    const layout = layoutMaxRects(items, 0, 2048);
    expect(layout.placements.map((p) => p.name).sort()).toEqual(['idle_0', 'idle_1', 'run_0']);
  });
});

describe('layoutAtlas', () => {
  it('按 mode 分派', () => {
    const grid = layoutAtlas(items, { mode: 'grid', padding: 0, maxSize: 2048 });
    const packed = layoutAtlas(items, { mode: 'maxrects', padding: 0, maxSize: 2048 });
    expect(grid.width).toBe(96);
    expect(packed.placements).toHaveLength(3);
  });
});

describe('buildSpritesheet', () => {
  it('输出 @1 白名单结构，帧坐标与布局一致', () => {
    const layout = layoutGrid(items, 0, 2048);
    const sheet = buildSpritesheet(layout, 'atlas.png');
    expect(sheet.format).toBe('ash-hub-spritesheet@1');
    expect(sheet.meta).toMatchObject({
      app: 'ash-hub',
      image: 'atlas.png',
      format: 'RGBA8888',
      size: { w: 96, h: 64 },
      scale: '1',
    });
    expect(sheet.frames.run_0.frame).toEqual({ x: 0, y: 32, w: 48, h: 32 });
    expect(sheet.frames.run_0.rotated).toBe(false);
    expect(sheet.frames.run_0.sourceSize).toEqual({ w: 48, h: 32 });
  });
});
