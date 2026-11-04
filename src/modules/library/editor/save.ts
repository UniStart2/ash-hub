import type { AssetIntegrity, AssetLocator } from '../types';
import { buildIntegrity } from './integrity';
import { rememberHandle, rememberPreviewUrl } from './handles';

// 落盘通道（docs/specs/p3-asset-editor.md「产物、落盘与校验」）：
// Chromium 用 showSaveFilePicker 拿到句柄 → 可自动校验；
// 其余浏览器降级为 <a download>，只知文件名（浏览器不暴露下载位置）。

export interface SavedExport {
  locator: AssetLocator;
  integrity: AssetIntegrity;
}

interface WritableLike {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
}

interface SaveHandleLike {
  createWritable(): Promise<WritableLike>;
  getFile(): Promise<File>;
}

interface SavePickerWindow {
  showSaveFilePicker?: (options?: { suggestedName?: string }) => Promise<SaveHandleLike>;
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * 保存产物并返回可入库的定位与校验基准。
 * 用户取消返回 null（不写版本链，不产生半条记录）。
 */
export async function saveExport(blob: Blob, suggestedName: string): Promise<SavedExport | null> {
  const integrity = await buildIntegrity(blob);
  const picker = (window as unknown as SavePickerWindow).showSaveFilePicker;

  if (picker) {
    try {
      const handle = await picker({ suggestedName });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      const id = crypto.randomUUID();
      rememberHandle(id, handle);
      // 同一会话内让新版本立刻可预览；地址与句柄同生命周期
      rememberPreviewUrl(id, blob);
      return { locator: { kind: 'handle', id }, integrity };
    } catch (err) {
      if ((err as Error).name === 'AbortError') return null;
      // 其余错误（权限拒绝等）退化到下载，不让用户白点一次
    }
  }

  downloadBlob(blob, suggestedName);
  return { locator: { kind: 'file', name: suggestedName }, integrity };
}
