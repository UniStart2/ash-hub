import { describe, expect, it } from 'vitest';
import { mediaUrl } from './media';
import type { AssetVersion } from '../types';

const base = { tag: 'v1.0', date: '2026-11-01', note: '', format: 'PNG', meta: {} };

describe('mediaUrl', () => {
  it('url 形态直接返回地址', () => {
    const v: AssetVersion = { ...base, locator: { kind: 'url', url: 'https://cdn.test/a.png' } };
    expect(mediaUrl(v)).toBe('https://cdn.test/a.png');
  });

  it('句柄形态返回 null：未持久化前拿不到 File', () => {
    const v: AssetVersion = { ...base, locator: { kind: 'handle', id: 'h1' } };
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
