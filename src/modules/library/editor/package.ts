// 多文件打包：图集类产物是「PNG + JSON」两份，浏览器一次只能落一个文件，
// 因此统一装进 zip 再走落盘通道（docs/specs/p3-asset-editor.md「游戏向导出」）。

import { zipSync } from 'fflate';

export interface PackageFile {
  name: string;
  data: Uint8Array;
}

/** JSON 文本转字节：UTF-8，保留中文帧名 */
export function jsonBytes(value: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(value, null, 2));
}

/**
 * 打包为 zip Blob。同名条目直接报错——静默覆盖会让用户以为少导出了东西。
 * 使用 `level: 9`：图集 PNG 本身已压缩，JSON 才是压缩的主要收益点，代价可忽略。
 */
export function zipFiles(files: PackageFile[]): Blob {
  const seen = new Set<string>();
  const entries: Record<string, Uint8Array> = {};
  for (const file of files) {
    if (seen.has(file.name)) throw new Error(`打包内出现同名条目：${file.name}`);
    seen.add(file.name);
    entries[file.name] = file.data;
  }
  return new Blob([zipSync(entries, { level: 9 })], { type: 'application/zip' });
}
