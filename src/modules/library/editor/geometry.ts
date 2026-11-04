// 图像编辑的几何与参数计算（纯函数，无 DOM）。
// 坐标系约定：裁切框一律在「朝向坐标系」内——即先旋转/翻转，再裁切。
// 渲染管线（exportImage.ts）必须按同一约定消费，否则预览与产物会错位。

export interface Size {
  w: number;
  h: number;
}

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Rotation = 0 | 90 | 180 | 270;
export type ScaleMode = 'nearest' | 'bilinear';
export type OutputFormat = 'png' | 'jpeg' | 'webp';
/** 100 = 原始；与 CSS filter 同单位，预览与产物共用同一份数值 */
export interface FilterState {
  brightness: number;
  contrast: number;
  saturate: number;
}

export const ASPECT_PRESETS = [
  { key: 'free', label: '自由', ratio: null as number | null },
  { key: '1:1', label: '1:1', ratio: 1 },
  { key: '16:9', label: '16:9', ratio: 16 / 9 },
  { key: '1:2', label: '1:2', ratio: 1 / 2 },
  { key: '2:1', label: '2:1', ratio: 2 },
] as const;

export type AspectKey = (typeof ASPECT_PRESETS)[number]['key'];

export const ROTATIONS: Rotation[] = [0, 90, 180, 270];

export const OUTPUT_FORMATS = [
  { key: 'png', label: 'PNG', mime: 'image/png', ext: 'png', lossy: false },
  { key: 'jpeg', label: 'JPEG', mime: 'image/jpeg', ext: 'jpg', lossy: true },
  { key: 'webp', label: 'WebP', mime: 'image/webp', ext: 'webp', lossy: true },
] as const;

export function formatSpec(format: OutputFormat) {
  return OUTPUT_FORMATS.find((f) => f.key === format) ?? OUTPUT_FORMATS[0];
}

export function ratioOf(key: AspectKey): number | null {
  return ASPECT_PRESETS.find((p) => p.key === key)?.ratio ?? null;
}

/** 旋转后的画布尺寸：90/270 交换宽高 */
export function orientedSize(size: Size, rotation: Rotation): Size {
  return rotation % 180 === 0 ? { w: size.w, h: size.h } : { w: size.h, h: size.w };
}

export function fullCrop(size: Size): CropRect {
  return { x: 0, y: 0, w: size.w, h: size.h };
}

/** 夹取到边界内；宽高下限 1px，全部取整（canvas 不接受非整数矩形） */
export function clampCrop(crop: CropRect, bounds: Size): CropRect {
  const w = Math.max(1, Math.min(Math.round(crop.w), bounds.w));
  const h = Math.max(1, Math.min(Math.round(crop.h), bounds.h));
  const x = Math.max(0, Math.min(Math.round(crop.x), bounds.w - w));
  const y = Math.max(0, Math.min(Math.round(crop.y), bounds.h - h));
  return { x, y, w, h };
}

/** 给定比例，在边界内取居中的最大框 */
export function cropForAspect(ratio: number, bounds: Size): CropRect {
  let w = bounds.w;
  let h = Math.round(w / ratio);
  if (h > bounds.h) {
    h = bounds.h;
    w = Math.round(h * ratio);
  }
  return clampCrop(
    { x: Math.round((bounds.w - w) / 2), y: Math.round((bounds.h - h) / 2), w, h },
    bounds,
  );
}

/** 按比例约束调整后的框：以拖拽点对面为锚点，扩张/收缩但不变形 */
export function cropWithAspect(crop: CropRect, ratio: number | null, bounds: Size): CropRect {
  if (!ratio) return clampCrop(crop, bounds);
  const w = Math.max(1, Math.round(crop.w));
  const h = Math.max(1, Math.round(w / ratio));
  const anchored = { x: crop.x, y: crop.y, w, h };
  // 越界时按可用空间收缩，再交给 clampCrop 兜底
  if (anchored.x + w > bounds.w) anchored.x = Math.max(0, bounds.w - w);
  if (anchored.y + h > bounds.h) anchored.y = Math.max(0, bounds.h - h);
  return clampCrop(anchored, bounds);
}

/** 输出尺寸：未指定缩放时等于裁切尺寸 */
export function outputSize(crop: CropRect, scale: Size | null): Size {
  if (!scale) return { w: Math.max(1, crop.w), h: Math.max(1, crop.h) };
  return { w: Math.max(1, Math.round(scale.w)), h: Math.max(1, Math.round(scale.h)) };
}

/** 等比缩放：按倍率取整，宽高至少 1px（像素风常用 2× 整数放大） */
export function scaledSize(crop: CropRect, factor: number): Size {
  return {
    w: Math.max(1, Math.round(crop.w * factor)),
    h: Math.max(1, Math.round(crop.h * factor)),
  };
}

/** 与 CSS filter / ctx.filter 同串的滤镜表达式；全 100 时返回 'none' */
export function cssFilter(filter: FilterState): string {
  const parts: string[] = [];
  if (filter.brightness !== 100) parts.push(`brightness(${filter.brightness}%)`);
  if (filter.contrast !== 100) parts.push(`contrast(${filter.contrast}%)`);
  if (filter.saturate !== 100) parts.push(`saturate(${filter.saturate}%)`);
  return parts.length ? parts.join(' ') : 'none';
}

export interface EditSummaryInput {
  crop: CropRect;
  oriented: Size;
  rotation: Rotation;
  flipH: boolean;
  flipV: boolean;
  out: Size;
  scaleMode: ScaleMode;
  filter: FilterState;
}

/** 版本备注：只写实际发生的操作，未改动时明确写「原样导出」 */
export function editSummary(input: EditSummaryInput): string {
  const parts: string[] = [];
  const full =
    input.crop.x === 0 &&
    input.crop.y === 0 &&
    input.crop.w === input.oriented.w &&
    input.crop.h === input.oriented.h;
  if (!full) parts.push(`裁切 ${input.crop.w}×${input.crop.h}`);
  if (input.rotation !== 0) parts.push(`旋转 ${input.rotation}°`);
  if (input.flipH) parts.push('水平翻转');
  if (input.flipV) parts.push('垂直翻转');
  if (input.out.w !== input.crop.w || input.out.h !== input.crop.h) {
    parts.push(
      `缩放 ${input.out.w}×${input.out.h}（${input.scaleMode === 'nearest' ? '最近邻' : '双线性'}）`,
    );
  }
  const filter = cssFilter(input.filter);
  if (filter !== 'none') parts.push(`滤镜 ${filter}`);
  return parts.length ? parts.join(' · ') : '原样导出';
}

/** 字节数 → 人类可读（与 mock 的 meta.size 同风格） */
export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
