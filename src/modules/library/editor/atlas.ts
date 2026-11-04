// 精灵表布局与 @1 JSON schema（纯函数，无 DOM）。
// 坐标系：所有矩形以图集左上角为原点，单位像素，整数。
// 帧命名 = 源文件名去扩展名；重名由调用方去重（naming.ts 的 dedupeName）。

import { MaxRectsPacker } from 'maxrects-packer';
import { dedupeName } from './naming';

export interface AtlasItem {
  /** 已去重的帧名 */
  name: string;
  w: number;
  h: number;
}

export interface Placement {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AtlasLayout {
  width: number;
  height: number;
  placements: Placement[];
}

export type PackMode = 'grid' | 'maxrects';

export interface AtlasOptions {
  mode: PackMode;
  /** 帧间距，也是边缘留白 */
  padding: number;
  /** 单张图集上限（边长）；超出即报错，v1 不做 multipack */
  maxSize: number;
}

export interface SpriteFrame {
  frame: { x: number; y: number; w: number; h: number };
  rotated: false;
  trimmed: false;
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
}

export interface SpriteSheet {
  format: 'ash-hub-spritesheet@1';
  frames: Record<string, SpriteFrame>;
  meta: {
    app: 'ash-hub';
    image: string;
    format: 'RGBA8888';
    size: { w: number; h: number };
    scale: string;
  };
}

/** 帧名取自文件名，保留原有顺序（网格模式的行优先布局依赖顺序） */
export function itemsFromNames(names: string[], sizes: { w: number; h: number }[]): AtlasItem[] {
  const used = new Set<string>();
  return names.map((raw, i) => {
    const stem = raw.replace(/\.[^.]+$/, '') || `frame${i}`;
    const size = sizes[i] ?? { w: 1, h: 1 };
    return { name: dedupeName(stem, used), w: Math.max(1, size.w), h: Math.max(1, size.h) };
  });
}

/** 等距网格：行优先，单元格取最大帧尺寸——像素风切片最直观 */
export function layoutGrid(items: AtlasItem[], padding: number, maxSize: number): AtlasLayout {
  if (items.length === 0) return { width: 0, height: 0, placements: [] };
  const cellW = Math.max(...items.map((i) => i.w));
  const cellH = Math.max(...items.map((i) => i.h));
  const cols = Math.ceil(Math.sqrt(items.length));
  const rows = Math.ceil(items.length / cols);
  const width = cols * (cellW + padding) + padding;
  const height = rows * (cellH + padding) + padding;

  if (width > maxSize || height > maxSize) {
    throw new Error(`网格布局需要 ${width}×${height}，超过单图上限 ${maxSize}px`);
  }

  const placements = items.map((item, index) => ({
    name: item.name,
    x: padding + (index % cols) * (cellW + padding),
    y: padding + Math.floor(index / cols) * (cellH + padding),
    w: item.w,
    h: item.h,
  }));
  return { width, height, placements };
}

/** 紧凑装箱：maxrects 贪心，面积利用率高但坐标不规则 */
export function layoutMaxRects(items: AtlasItem[], padding: number, maxSize: number): AtlasLayout {
  if (items.length === 0) return { width: 0, height: 0, placements: [] };
  const packer = new MaxRectsPacker(maxSize, maxSize, padding, {
    smart: true,
    pot: false,
    square: false,
    allowRotation: false,
  });
  items.forEach((item) => packer.add(item.w, item.h, item.name));

  const bins = packer.bins;
  if (bins.length > 1) {
    throw new Error(`${items.length} 帧超出单图上限 ${maxSize}px，v1 不支持多图集`);
  }
  const bin = bins[0];
  const placements: Placement[] = bin.rects.map((rect) => ({
    name: String(rect.data),
    x: rect.x,
    y: rect.y,
    w: rect.width,
    h: rect.height,
  }));
  return { width: bin.width, height: bin.height, placements };
}

export function layoutAtlas(items: AtlasItem[], options: AtlasOptions): AtlasLayout {
  const padding = Math.max(0, Math.round(options.padding));
  return options.mode === 'grid'
    ? layoutGrid(items, padding, options.maxSize)
    : layoutMaxRects(items, padding, options.maxSize);
}

/**
 * 构造 @1 JSON。字段是白名单：新增只能追加，加载器忽略未知字段；
 * 破坏性变更升 @2（docs/specs/p3-asset-editor.md「精灵表 JSON」）。
 */
export function buildSpritesheet(
  layout: AtlasLayout,
  imageName: string,
  scale: string = '1',
): SpriteSheet {
  const frames: Record<string, SpriteFrame> = {};
  for (const p of layout.placements) {
    frames[p.name] = {
      frame: { x: p.x, y: p.y, w: p.w, h: p.h },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: p.w, h: p.h },
      sourceSize: { w: p.w, h: p.h },
    };
  }
  return {
    format: 'ash-hub-spritesheet@1',
    frames,
    meta: {
      app: 'ash-hub',
      image: imageName,
      format: 'RGBA8888',
      size: { w: layout.width, h: layout.height },
      scale,
    },
  };
}
