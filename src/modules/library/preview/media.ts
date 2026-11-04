import type { AssetVersion } from '../types';
import { getPreviewUrl } from '../editor/handles';

/**
 * locator → 可直接交给 <img>/<video>/<audio> 的地址。
 * - `url`：外链，直接可用
 * - `handle`：只有本次会话内刚导出的产物有 object URL；刷新后返回 null
 * - `file`：浏览器无法按路径读取，永远 null
 * 返回 null 时调用方走「资源不可用」分支，而不是渲染破图。
 */
export function mediaUrl(version: AssetVersion): string | null {
  const { locator } = version;
  if (locator.kind === 'url') return locator.url;
  if (locator.kind === 'handle') return getPreviewUrl(locator.id) ?? null;
  return null;
}
