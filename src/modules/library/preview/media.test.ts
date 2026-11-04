import { afterEach, describe, expect, it, vi } from 'vitest';
import { mediaUrl } from './media';
import { clearHandles, rememberPreviewUrl } from '../editor/handles';
import type { AssetVersion } from '../types';

const base = { tag: 'v1.0', date: '2026-11-01', note: '', format: 'PNG', meta: {} };

afterEach(() => {
  clearHandles();
  vi.unstubAllGlobals();
});

describe('mediaUrl', () => {
  it('url 形态直接返回地址', () => {
    const v: AssetVersion = { ...base, locator: { kind: 'url', url: 'https://cdn.test/a.png' } };
    expect(mediaUrl(v)).toBe('https://cdn.test/a.png');
  });

  it('句柄形态：本次会话内导出过则可预览', () => {
    vi.stubGlobal('URL', { ...URL, createObjectURL: () => 'blob:preview-1', revokeObjectURL() {} });
    rememberPreviewUrl('h1', new Blob(['x']));
    const v: AssetVersion = { ...base, locator: { kind: 'handle', id: 'h1' } };
    expect(mediaUrl(v)).toBe('blob:preview-1');
  });

  it('句柄形态：无会话内地址时返回 null（刷新后或外部写入）', () => {
    const v: AssetVersion = { ...base, locator: { kind: 'handle', id: 'h-unknown' } };
    expect(mediaUrl(v)).toBeNull();
  });

  it('纯文件名形态返回 null：浏览器无法按路径读取', () => {
    const v: AssetVersion = {
      ...base,
      locator: { kind: 'file', name: 'a.png', suggestedPath: '/Users/x/Downloads' },
    };
    expect(mediaUrl(v)).toBeNull();
  });
});
