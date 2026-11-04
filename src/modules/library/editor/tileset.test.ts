import { describe, expect, it } from 'vitest';
import { buildTileset, tilesetGrid } from './tileset';

const base = {
  image: 'tiles.png',
  imageW: 256,
  imageH: 128,
  tileW: 32,
  tileH: 32,
  margin: 0,
  spacing: 0,
};

describe('tilesetGrid', () => {
  it('无留白时按整除切分', () => {
    expect(tilesetGrid(base)).toEqual({ columns: 8, rows: 4 });
  });

  it('留白与间隔会减少可用列数', () => {
    // 可用区 240×112，每个瓦片占 36（32 + 间隔 4）→ 6 列 3 行
    expect(tilesetGrid({ ...base, margin: 8, spacing: 4 })).toEqual({ columns: 6, rows: 3 });
  });

  it('瓦片比图还大时为 0', () => {
    expect(tilesetGrid({ ...base, tileW: 512 })).toEqual({ columns: 0, rows: 4 });
  });
});

describe('buildTileset', () => {
  it('瓦片坐标按行列推算，id 行优先连续', () => {
    const tiles = buildTileset({ ...base, imageW: 64, imageH: 64, tileW: 32, tileH: 32 });
    expect(tiles.columns).toBe(2);
    expect(tiles.rows).toBe(2);
    expect(tiles.tiles).toEqual([
      { id: 0, x: 0, y: 0, w: 32, h: 32 },
      { id: 1, x: 32, y: 0, w: 32, h: 32 },
      { id: 2, x: 0, y: 32, w: 32, h: 32 },
      { id: 3, x: 32, y: 32, w: 32, h: 32 },
    ]);
    expect(tiles.format).toBe('ash-hub-tileset@1');
  });

  it('margin 与 spacing 参与坐标计算', () => {
    const tiles = buildTileset({
      ...base,
      imageW: 100,
      imageH: 100,
      margin: 4,
      spacing: 4,
      tileW: 40,
      tileH: 40,
    });
    expect(tiles.columns).toBe(2);
    expect(tiles.tiles[1]).toEqual({ id: 1, x: 48, y: 4, w: 40, h: 40 });
  });

  it('切不出瓦片时抛错，不返回空图集', () => {
    expect(() => buildTileset({ ...base, tileW: 512 })).toThrow(/切不出任何瓦片/);
  });

  it('非法边长直接拒绝', () => {
    expect(() => buildTileset({ ...base, tileW: 0 })).toThrow(/必须大于 0/);
    expect(() => buildTileset({ ...base, margin: -1 })).toThrow(/不能为负/);
  });
});
