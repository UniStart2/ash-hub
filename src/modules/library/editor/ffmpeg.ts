// ffmpeg.wasm 封装：懒加载单例 + 转码执行 + 失败时回带日志。
//
// 许可：@ffmpeg/core 为 GPL-2.0-or-later，本项目按 **GPL-3.0 聚合**处置
// （docs/specs/p3-asset-editor.md「依赖准则」、THIRD-PARTY-NOTICES.md）。
// 因此 core 必须作为**独立资源在运行时加载**，不得被编入本项目 bundle：
// 这里用 Vite 的 ?url / ?worker&url 只取得地址，真正的 wasm 由 worker 自己取。
//
// 部署约束：GitHub Pages 拿不到 crossOriginIsolated → 只能单线程 core（core-mt 排除）。

import { FFmpeg } from '@ffmpeg/ffmpeg';
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';
import classWorkerURL from '@ffmpeg/ffmpeg/worker?worker&url';
import { emitCoreProgress, loadCoreWasm } from './coreLoader';

/** 首次加载要下载的体积（wasm 约 32 MB），UI 必须提前告知 */
export const FFMPEG_PAYLOAD_HINT = '首次使用需下载约 32 MB 转码引擎';

let instance: FFmpeg | null = null;
let pending: Promise<FFmpeg> | null = null;
const logs: string[] = [];

function remember(type: string, message: string) {
  logs.push(`${type}: ${message}`);
  if (logs.length > 40) logs.shift();
}

export function isFfmpegReady(): boolean {
  return !!instance?.loaded;
}

/** 懒加载：第一次真正需要转码时才下载引擎；并发调用共享同一个 Promise */
export async function loadFfmpeg(): Promise<FFmpeg> {
  if (instance?.loaded) return instance;
  if (pending) return await pending;

  pending = (async () => {
    const ffmpeg = new FFmpeg();
    ffmpeg.on('log', ({ type, message }) => remember(type, message));

    // 自己取 wasm：能上报进度，也能进 Cache Storage。
    // 交给 core 的是 blob: 地址，worker 读它等同于读同源资源，许可边界不变。
    const { blob: wasmBlob, fromCache } = await loadCoreWasm(wasmURL);
    const localWasmUrl = URL.createObjectURL(wasmBlob);
    try {
      await ffmpeg.load({ coreURL, wasmURL: localWasmUrl, classWorkerURL });
    } finally {
      // 实例化已完成，wasm 已进内存；回收句柄避免长期占着 Blob URL
      URL.revokeObjectURL(localWasmUrl);
    }

    instance = ffmpeg;
    emitCoreProgress({
      loaded: wasmBlob.size,
      total: wasmBlob.size,
      ratio: 1,
      fromCache,
      done: true,
    });
    return ffmpeg;
  })();

  try {
    return await pending;
  } catch (err) {
    pending = null;
    throw new Error(`转码引擎加载失败：${(err as Error).message}`, { cause: err });
  }
}

export interface TranscodeRequest {
  /** 输入文件名（带扩展名，ffmpeg 靠它判容器） */
  inputName: string;
  /**
   * 输入字节。⚠️ 会在 writeFile 时被 transfer 给 worker（原数组被 detach），
   * 调用方若还要用同一份数据（算哈希等），先自行复制。
   */
  data: Uint8Array;
  outputName: string;
  args: string[];
  signal?: AbortSignal;
  /** 0..1；仅在输入输出时长可比时准确（裁剪场景只作参考） */
  onProgress?: (ratio: number) => void;
}

function mimeFor(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    mp3: 'audio/mpeg',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    wav: 'audio/wav',
    mp4: 'video/mp4',
    webm: 'video/webm',
    png: 'image/png',
  };
  return map[ext] ?? 'application/octet-stream';
}

/**
 * 执行一次转码：写输入 → exec → 读输出。
 * 非零退出码会把最近的 ffmpeg 日志带进错误信息——否则用户只看到 "exit 1"。
 */
export async function transcode(request: TranscodeRequest): Promise<Blob> {
  const ffmpeg = await loadFfmpeg();
  logs.length = 0;
  const onProgress = ({ progress }: { progress: number }) => {
    if (Number.isFinite(progress)) request.onProgress?.(Math.min(1, Math.max(0, progress)));
  };
  if (request.onProgress) ffmpeg.on('progress', onProgress);
  try {
    await ffmpeg.writeFile(request.inputName, request.data);
    const code = await ffmpeg.exec(request.args, 60_000 * 10);
    if (code !== 0) {
      throw new Error(`ffmpeg 退出码 ${code}\n${logs.slice(-3).join('\n')}`);
    }
    const output = await ffmpeg.readFile(request.outputName);
    const bytes =
      typeof output === 'string' ? new TextEncoder().encode(output) : new Uint8Array(output);
    return new Blob([bytes], { type: mimeFor(request.outputName) });
  } finally {
    // 清理虚拟 FS，避免多次导出把内存堆满（wasm32 上限 2 GB）
    await ffmpeg.deleteFile(request.inputName).catch(() => undefined);
    await ffmpeg.deleteFile(request.outputName).catch(() => undefined);
  }
}

export async function fileBytes(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}
