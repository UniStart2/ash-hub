// 会话内文件句柄注册表。P3 只做内存登记：刷新即失效，条目自然落到 unknown。
// P4 换成 IndexedDB 持久化时，只需替换本文件实现，调用方不变。

export interface FileHandleLike {
  getFile(): Promise<File>;
}

const handles = new Map<string, FileHandleLike>();

export function rememberHandle(id: string, handle: FileHandleLike): void {
  handles.set(id, handle);
}

export function getHandle(id: string): FileHandleLike | undefined {
  return handles.get(id);
}

/** 测试与显式重置用 */
export function clearHandles(): void {
  handles.clear();
}
