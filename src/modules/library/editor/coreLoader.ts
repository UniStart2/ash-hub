// wasm 取用的独立环节：流式下载 + 进度广播 + Cache Storage 复用。
// 与 Vite 的 ?url 导入解耦，便于单测（见 coreLoader.test.ts）。

export interface CoreLoadProgress {
  loaded: number;
  total: number;
  /** 0..1；服务端没给 content-length 时为 0 */
  ratio: number;
  fromCache: boolean;
  done: boolean;
}

const progressListeners = new Set<(state: CoreLoadProgress) => void>();

/**
 * 订阅引擎下载进度。放在模块级而不是组件里：
 * 预加载按钮与面板里的导出都会触发同一份下载，两个入口要看到同一条进度。
 */
export function onCoreProgress(listener: (state: CoreLoadProgress) => void): () => void {
  progressListeners.add(listener);
  return () => progressListeners.delete(listener);
}

export function emitCoreProgress(state: CoreLoadProgress) {
  progressListeners.forEach((listener) => listener(state));
}

/** 缓存名带版本：换了 core 版本即失效，避免读到旧 wasm */
export const CORE_CACHE = 'ash-hub-ffmpeg-core@0.12.10';

/**
 * 取 wasm 字节：先查 Cache Storage（第二次进站直接命中，不再走网络），
 * 未命中则流式读取并上报进度，读完写回缓存（写失败不影响本次使用）。
 */
export async function loadCoreWasm(url: string): Promise<{ blob: Blob; fromCache: boolean }> {
  const cached = await readCache(url);
  if (cached) {
    emitCoreProgress({
      loaded: cached.size,
      total: cached.size,
      ratio: 1,
      fromCache: true,
      done: false,
    });
    return { blob: cached, fromCache: true };
  }

  const response = await fetch(url);
  if (!response.ok) throw new Error(`wasm 下载失败 HTTP ${response.status}`);
  const total = Number(response.headers.get('content-length') ?? 0);
  // lib.dom 把 BlobPart 收紧到 ArrayBuffer 视图；流分片在运行时可直接入 Blob，
  // 这里保留分片不合并，省掉一次 32 MB 拷贝。
  const chunks: BlobPart[] = [];
  let loaded = 0;

  const reader = response.body?.getReader();
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      chunks.push(value as unknown as BlobPart);
      loaded += value.length;
      emitCoreProgress({
        loaded,
        total,
        ratio: total ? Math.min(1, loaded / total) : 0,
        fromCache: false,
        done: false,
      });
    }
  } else {
    chunks.push((await response.arrayBuffer()) as ArrayBuffer);
  }

  const blob = new Blob(chunks, { type: 'application/wasm' });
  await writeCache(url, blob);
  return { blob, fromCache: false };
}

// 缓存访问一律吞异常：隐私模式、配额满都不该阻断转码
async function readCache(url: string): Promise<Blob | null> {
  try {
    const cache = await caches.open(CORE_CACHE);
    const hit = await cache.match(url);
    return hit ? await hit.blob() : null;
  } catch {
    return null;
  }
}

async function writeCache(url: string, blob: Blob): Promise<void> {
  try {
    const cache = await caches.open(CORE_CACHE);
    await cache.put(url, new Response(blob, { headers: { 'content-type': 'application/wasm' } }));
  } catch {
    // 配额满 / 隐私模式：缓存失败不阻断本次加载
  }
}
