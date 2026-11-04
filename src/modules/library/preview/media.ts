import type { AssetVersion } from '../types';

/**
 * locator → 可直接交给 <img>/<video>/<audio> 的地址。
 * 句柄与纯文件名形态当前无可用地址（句柄需 P4 持久化后 getFile()），返回 null，
 * 由调用方走「资源不可用」分支而不是渲染破图。
 */
export function mediaUrl(version: AssetVersion): string | null {
  return version.locator.kind === 'url' ? version.locator.url : null;
}
