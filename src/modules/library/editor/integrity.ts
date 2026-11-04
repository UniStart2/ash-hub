import type { AssetIntegrity } from '../types';

/** 超过此体积只记 size：SHA-256 要整块读入，大文件代价高且收益低（P3 规格约定） */
export const SHA256_MAX_BYTES = 64 * 1024 * 1024;

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** 导出产物的校验基准：size 总是记，sha256 按体积阈值决定 */
export async function buildIntegrity(blob: Blob): Promise<AssetIntegrity> {
  if (blob.size > SHA256_MAX_BYTES) return { size: blob.size };
  return { size: blob.size, sha256: await sha256Hex(await blob.arrayBuffer()) };
}

/**
 * 内容是否与记录一致。size 不符即否；记录里有 sha256 才做深比对——
 * 超过阈值的产物只记了 size，此时校验到此为止（UI 需标注「仅校验大小」）。
 */
export async function matchesIntegrity(blob: Blob, integrity: AssetIntegrity): Promise<boolean> {
  if (blob.size !== integrity.size) return false;
  if (!integrity.sha256) return true;
  return (await sha256Hex(await blob.arrayBuffer())) === integrity.sha256;
}
