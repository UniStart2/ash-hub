// 瓦片集切分描述（纯函数，无 DOM）。图集图片本身不改，JSON 描述切法。
// schema 同精灵表：白名单式最小子集，新增只能追加。

export interface TilesetInput {
  image: string;
  imageW: number;
  imageH: number;
  tileW: number;
  tileH: number;
  /** 边缘留白：图片四周不参与切分的像素 */
  margin: number;
  /** 瓦片之间的间隔像素 */
  spacing: number;
}

export interface Tile {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Tileset {
  format: 'ash-hub-tileset@1';
  image: string;
  imageSize: { w: number; h: number };
  tileSize: { w: number; h: number };
  margin: number;
  spacing: number;
  columns: number;
  rows: number;
  tiles: Tile[];
}

/** 可切出的列数/行数：不含留白与间隔都放不下的残边 */
export function tilesetGrid(
  input: Pick<TilesetInput, 'imageW' | 'imageH' | 'tileW' | 'tileH' | 'margin' | 'spacing'>,
): { columns: number; rows: number } {
  const usableW = input.imageW - input.margin * 2;
  const usableH = input.imageH - input.margin * 2;
  const columns = Math.floor((usableW + input.spacing) / (input.tileW + input.spacing));
  const rows = Math.floor((usableH + input.spacing) / (input.tileH + input.spacing));
  return { columns: Math.max(0, columns), rows: Math.max(0, rows) };
}

/** 越界的切分参数直接拒绝：静默产出 0 列会让用户以为按钮坏了 */
export function buildTileset(input: TilesetInput): Tileset {
  if (input.tileW < 1 || input.tileH < 1) throw new Error('瓦片边长必须大于 0');
  if (input.margin < 0 || input.spacing < 0) throw new Error('留白与间隔不能为负');

  const { columns, rows } = tilesetGrid(input);
  if (columns === 0 || rows === 0) {
    throw new Error(
      `当前参数切不出任何瓦片（图片 ${input.imageW}×${input.imageH}，瓦片 ${input.tileW}×${input.tileH}）`,
    );
  }

  const tiles: Tile[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      tiles.push({
        id: row * columns + col,
        x: input.margin + col * (input.tileW + input.spacing),
        y: input.margin + row * (input.tileH + input.spacing),
        w: input.tileW,
        h: input.tileH,
      });
    }
  }

  return {
    format: 'ash-hub-tileset@1',
    image: input.image,
    imageSize: { w: input.imageW, h: input.imageH },
    tileSize: { w: input.tileW, h: input.tileH },
    margin: input.margin,
    spacing: input.spacing,
    columns,
    rows,
    tiles,
  };
}
