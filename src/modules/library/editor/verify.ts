import type { AssetVersion } from '../types';
import { getHandle } from './handles';
import { matchesIntegrity } from './integrity';

// 三级校验（惰性，不轮询）：
//   1. 句柄存在性 —— 自动，唯一能给出确定结论的通道
//   2. size 比对   —— 用户重新选择文件后
//   3. sha256 深比对 —— 同上，且记录里有哈希时
// 浏览器无法按路径读文件，所以 `file` 形态永远只能是 unknown。

export type VersionStatus = 'valid' | 'missing' | 'unknown';

export async function verifyVersion(version: AssetVersion): Promise<VersionStatus> {
  const { locator } = version;
  if (locator.kind !== 'handle') return 'unknown';

  const handle = getHandle(locator.id);
  if (!handle) return 'unknown'; // 会话已结束（句柄未持久化）

  try {
    await handle.getFile();
    return 'valid';
  } catch {
    return 'missing'; // NotFoundError：文件被移动/删除，或权限被撤销
  }
}

/**
 * 位置的成因文案：`unknown` 有两种截然不同的原因，混为一谈会让用户
 * 以为「点校验就能修好」，而下载导出根本没有可校验的位置。
 */
export function locatorHint(version: AssetVersion): string {
  switch (version.locator.kind) {
    case 'handle':
      return '本机句柄 · 可自动校验';
    case 'file':
      return '下载导出 · 仅记录文件名';
    default:
      return '外链地址 · 无本地副本';
  }
}

/** unknown 状态下提示用户下一步该做什么 */
export function unknownHint(version: AssetVersion): string {
  switch (version.locator.kind) {
    case 'handle':
      return '句柄已失效 · 刷新后需重新选择文件';
    case 'file':
      return '不追踪位置 · 重新选择文件可比对内容';
    default:
      return '外链无本地副本 · 重新选择文件可比对内容';
  }
}

/** 用户重新选择文件后的内容校验：无 integrity 记录时无法判定，返回 false 交由 UI 提示 */
export async function verifyPickedFile(version: AssetVersion, file: File): Promise<boolean> {
  const { locator, integrity } = version;
  if (!integrity) return false;
  if (locator.kind === 'file' && file.name !== locator.name) return false;
  return matchesIntegrity(file, integrity);
}
