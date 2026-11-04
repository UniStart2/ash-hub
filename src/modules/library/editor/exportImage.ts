// 图像产物渲染管线：位图 → 朝向（旋转/翻转）→ 裁切 + 缩放 + 滤镜 → 编码。
// 与 geometry.ts 的坐标系约定一致：裁切框在朝向坐标系内。
//
// 翻转语义取「镜像当前显示」：先旋转再翻转（T = 平移 · 翻转 · 旋转），
// 与用户看见的画面一致，而不是镜像源图再把结果转 90°。

import {
  clampCrop,
  cssFilter,
  formatSpec,
  orientedSize,
  outputSize,
  type CropRect,
  type FilterState,
  type OutputFormat,
  type Rotation,
  type ScaleMode,
  type Size,
} from './geometry';

export type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export interface RenderInput {
  bitmap: ImageBitmap;
  rotation: Rotation;
  flipH: boolean;
  flipV: boolean;
  crop: CropRect;
  scale: Size | null;
  scaleMode: ScaleMode;
  filter: FilterState;
  format: OutputFormat;
  /** 0..1；无损格式忽略 */
  quality: number;
}

export function createCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

export function context2d(canvas: AnyCanvas): Ctx2D {
  const ctx = canvas.getContext('2d') as Ctx2D | null;
  if (!ctx) throw new Error('无法获取 2D 绘图上下文');
  return ctx;
}

/** 朝向层：旋转 + 翻转后的整幅画面，仍未裁切 */
function drawOriented(
  bitmap: ImageBitmap,
  rotation: Rotation,
  flipH: boolean,
  flipV: boolean,
): { canvas: AnyCanvas; size: Size } {
  const size = orientedSize({ w: bitmap.width, h: bitmap.height }, rotation);
  const canvas = createCanvas(size.w, size.h);
  const ctx = context2d(canvas);
  ctx.translate(size.w / 2, size.h / 2);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  return { canvas, size };
}

/** 预览用：把朝向层画进给定 canvas（滤镜交给 CSS，避免每次拖动都重编码） */
export function paintOriented(
  target: HTMLCanvasElement,
  bitmap: ImageBitmap,
  rotation: Rotation,
  flipH: boolean,
  flipV: boolean,
): Size {
  const size = orientedSize({ w: bitmap.width, h: bitmap.height }, rotation);
  if (target.width !== size.w) target.width = size.w;
  if (target.height !== size.h) target.height = size.h;
  const ctx = target.getContext('2d');
  if (!ctx) throw new Error('无法获取 2D 绘图上下文');
  ctx.clearRect(0, 0, size.w, size.h);
  ctx.save();
  ctx.translate(size.w / 2, size.h / 2);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  ctx.restore();
  return size;
}

export async function encodeCanvasBlob(
  canvas: AnyCanvas,
  mime: string,
  quality: number,
): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return await canvas.convertToBlob({ type: mime, quality });
  }
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('画布编码失败'))),
      mime,
      quality,
    );
  });
}

/** 解码任意 Blob 为位图（跨域源必须先 fetch 成 Blob，直接给 URL 会污染画布） */
export async function decodeImage(blob: Blob): Promise<ImageBitmap> {
  return await createImageBitmap(blob);
}

/**
 * 渲染产物。裁切/缩放/滤镜合并为一次 drawImage：
 * 中间不落额外位图，避免多次重采样导致细节丢失。
 */
export async function renderEdit(input: RenderInput): Promise<{ blob: Blob; size: Size }> {
  const oriented = drawOriented(input.bitmap, input.rotation, input.flipH, input.flipV);
  const crop = clampCrop(input.crop, oriented.size);
  const size = outputSize(crop, input.scale);
  const spec = formatSpec(input.format);

  const canvas = createCanvas(size.w, size.h);
  const ctx = context2d(canvas);
  ctx.imageSmoothingEnabled = input.scaleMode === 'bilinear';
  ctx.imageSmoothingQuality = 'high';
  // JPEG 无 alpha 通道：透明区域会被编码成黑色，显式铺白底更符合预期
  if (input.format === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size.w, size.h);
  }
  ctx.filter = cssFilter(input.filter);
  ctx.drawImage(oriented.canvas, crop.x, crop.y, crop.w, crop.h, 0, 0, size.w, size.h);

  const blob = await encodeCanvasBlob(canvas, spec.mime, input.quality);
  if (blob.type !== spec.mime) throw new Error(`浏览器不支持 ${spec.label} 编码`);
  return { blob, size };
}
