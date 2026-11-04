// 音视频面板与外壳的共享契约：面板产出「已就绪的产物 + 版本元信息」，外壳只负责落盘与写版本。
// 单独放 .ts 而不是从 .vue 里导出类型——SFC 的 script setup 不提供具名类型导出。

export interface MediaPayload {
  blob: Blob;
  /** 文件扩展名（不含点） */
  ext: string;
  /** 版本 format 字段，如 MP3 / WAV / ZIP / PNG */
  format: string;
  /** 版本备注，写明实际发生的操作 */
  note: string;
  meta: Record<string, string>;
}
