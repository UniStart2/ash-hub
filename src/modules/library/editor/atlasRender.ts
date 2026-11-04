// 图集渲染：把已解码的位图按布局画进一张画布（浏览器侧，纯绘制无业务判断）。

import { createCanvas, context2d, encodeCanvasBlob } from './exportImage';
import type { AtlasLayout, Placement } from './atlas';

export interface AtlasFrame {
  placement: Placement;
  bitmap: ImageBitmap;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** 精灵表按原像素摆放，任何重采样都会让像素风素材出现毛边——关闭平滑是硬规则 */
function paint(ctx: Ctx, frames: AtlasFrame[]): void {
  ctx.imageSmoothingEnabled = false;
  for (const frame of frames) {
    ctx.drawImage(frame.bitmap, frame.placement.x, frame.placement.y);
  }
}

/** 预览：直接画进页内 canvas（坐标与最终产物完全同源，所见即所得） */
export function paintAtlas(
  canvas: HTMLCanvasElement,
  frames: AtlasFrame[],
  layout: AtlasLayout,
): void {
  if (canvas.width !== layout.width) canvas.width = layout.width;
  if (canvas.height !== layout.height) canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法获取 2D 绘图上下文');
  ctx.clearRect(0, 0, layout.width, layout.height);
  paint(ctx, frames);
}

/** 产物编码 */
export async function renderAtlas(
  frames: AtlasFrame[],
  layout: AtlasLayout,
  mime = 'image/png',
): Promise<Blob> {
  const canvas = createCanvas(layout.width, layout.height);
  paint(context2d(canvas), frames);
  return await encodeCanvasBlob(canvas, mime, 1);
}

/** 瓦片集不重新拼图：切分只改 JSON，图片原样输出成 PNG 以保证无损 */
export async function renderSourcePng(bitmap: ImageBitmap): Promise<Blob> {
  const canvas = createCanvas(bitmap.width, bitmap.height);
  context2d(canvas).drawImage(bitmap, 0, 0);
  return await encodeCanvasBlob(canvas, 'image/png', 1);
}
