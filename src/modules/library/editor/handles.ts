// 会话内文件句柄注册表 + 产物预览地址。
// P3 只做内存登记：刷新即失效，条目自然落到 unknown。P4 换 IndexedDB 持久化时只改本文件。

export interface FileHandleLike {
  getFile(): Promise<File>;
}

const handles = new Map<string, FileHandleLike>();
const previewUrls = new Map<string, string>();

export function rememberHandle(id: string, handle: FileHandleLike): void {
  handles.set(id, handle);
}

export function getHandle(id: string): FileHandleLike | undefined {
  return handles.get(id);
}

/**
 * 产物落盘后登记会话内预览地址，让「刚导出的版本」立刻能看。
 * 只活在内存里：刷新后拿不到，预览回到不可用态——与句柄同生命周期，避免两套语义。
 */
export function rememberPreviewUrl(id: string, blob: Blob): void {
  const previous = previewUrls.get(id);
  if (previous) URL.revokeObjectURL(previous);
  previewUrls.set(id, URL.createObjectURL(blob));
}

export function getPreviewUrl(id: string): string | undefined {
  return previewUrls.get(id);
}

/** 测试与显式重置用；同时回收所有 object URL，防止泄漏 */
export function clearHandles(): void {
  handles.clear();
  previewUrls.forEach((url) => URL.revokeObjectURL(url));
  previewUrls.clear();
}
