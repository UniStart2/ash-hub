import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CORE_CACHE, emitCoreProgress, loadCoreWasm, onCoreProgress } from './coreLoader';

const URL_UNDER_TEST = '/assets/ffmpeg-core.wasm';

/** 分片流：模拟网络逐段到达，用于观测进度上报 */
function streamOf(chunks: Uint8Array[], headers: Record<string, string> = {}) {
  let index = 0;
  return {
    ok: true,
    status: 200,
    headers: { get: (key: string) => headers[key] ?? null },
    body: {
      getReader: () => ({
        read: async () => {
          if (index >= chunks.length) return { done: true, value: undefined };
          const value = chunks[index];
          index += 1;
          return { done: false, value };
        },
      }),
    },
  };
}

function installCaches() {
  const store = new Map<string, Response>();
  const cache = {
    match: async (url: string) => store.get(url),
    put: async (url: string, response: Response) => void store.set(url, response),
    keys: async () => [...store.keys()],
  };
  vi.stubGlobal('caches', {
    open: async (name: string) => {
      expect(name).toBe(CORE_CACHE);
      return cache;
    },
    keys: async () => (store.size ? [CORE_CACHE] : []),
  });
  return store;
}

describe('loadCoreWasm', () => {
  let store: Map<string, Response>;
  let progress: number[];

  beforeEach(() => {
    store = installCaches();
    progress = [];
    return () => undefined;
  });

  it('流式下载时逐段上报进度，并把结果写入缓存', async () => {
    const chunks = [new Uint8Array(400), new Uint8Array(300), new Uint8Array(300)];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => streamOf(chunks, { 'content-length': '1000' })),
    );
    const off = onCoreProgress((state) => {
      if (!state.fromCache) progress.push(state.loaded);
    });

    const { blob, fromCache } = await loadCoreWasm(URL_UNDER_TEST);
    off();

    expect(fromCache).toBe(false);
    expect(blob.size).toBe(1000);
    // 每片一次上报：累计字节单调递增到总量
    expect(progress).toEqual([400, 700, 1000]);
    expect(store.get(URL_UNDER_TEST)).toBeTruthy();
    expect((await store.get(URL_UNDER_TEST)!.blob()).size).toBe(1000);
  });

  it('缓存命中时不再走网络，并以 fromCache 上报', async () => {
    store.set(URL_UNDER_TEST, new Response(new Uint8Array(1000)));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const states: string[] = [];
    const off = onCoreProgress((state) => states.push(`${state.fromCache}:${state.ratio}`));

    const { blob, fromCache } = await loadCoreWasm(URL_UNDER_TEST);
    off();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(fromCache).toBe(true);
    expect(blob.size).toBe(1000);
    expect(states).toEqual(['true:1']);
  });

  it('没有 content-length 时仍上报已下载字节，ratio 保持 0', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => streamOf([new Uint8Array(250), new Uint8Array(250)])),
    );
    const ratios: number[] = [];
    const loaded: number[] = [];
    const off = onCoreProgress((state) => {
      ratios.push(state.ratio);
      loaded.push(state.loaded);
    });

    const { blob } = await loadCoreWasm(URL_UNDER_TEST);
    off();

    expect(blob.size).toBe(500);
    expect(loaded).toEqual([250, 500]);
    expect(ratios).toEqual([0, 0]);
  });

  it('HTTP 失败时抛错且不写缓存', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 503, headers: { get: () => null } })),
    );

    await expect(loadCoreWasm(URL_UNDER_TEST)).rejects.toThrow('HTTP 503');
    expect(store.size).toBe(0);
  });

  it('缓存不可用时退回网络，不阻断加载', async () => {
    vi.stubGlobal('caches', {
      open: async () => {
        throw new Error('SecurityError');
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => streamOf([new Uint8Array(128)], { 'content-length': '128' })),
    );

    const { blob, fromCache } = await loadCoreWasm(URL_UNDER_TEST);

    expect(fromCache).toBe(false);
    expect(blob.size).toBe(128);
  });
});

describe('emitCoreProgress', () => {
  it('取消订阅后不再收到事件', () => {
    let count = 0;
    const off = onCoreProgress(() => (count += 1));
    emitCoreProgress({ loaded: 1, total: 2, ratio: 0.5, fromCache: false, done: false });
    off();
    emitCoreProgress({ loaded: 2, total: 2, ratio: 1, fromCache: false, done: true });
    expect(count).toBe(1);
  });
});
