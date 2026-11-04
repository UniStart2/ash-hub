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

/** 用户重新选择文件后的内容校验：无 integrity 记录时无法判定，返回 false 交由 UI 提示 */
export async function verifyPickedFile(version: AssetVersion, file: File): Promise<boolean> {
  const { locator, integrity } = version;
  if (!integrity) return false;
  if (locator.kind === 'file' && file.name !== locator.name) return false;
  return matchesIntegrity(file, integrity);
}
