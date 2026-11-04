import { beforeEach, describe, expect, it } from 'vitest';
import { clearHandles, rememberHandle } from './handles';
import { verifyPickedFile, verifyVersion } from './verify';
import type { AssetVersion } from '../types';

const version = (over: Partial<AssetVersion>): AssetVersion => ({
  tag: 'v1.0',
  date: '2026-11-04',
  note: '',
  locator: { kind: 'url', url: 'https://cdn.test/a.png' },
  format: 'PNG',
  meta: {},
  ...over,
});

const readable = { getFile: async () => new File(['x'], 'a.png') };
const revoked = {
  getFile: async () => {
    throw Object.assign(new Error('gone'), { name: 'NotFoundError' });
  },
};

describe('verifyVersion', () => {
  beforeEach(() => clearHandles());

  it('url 形态无法本地校验 → unknown', async () => {
    expect(await verifyVersion(version({}))).toBe('unknown');
  });

  it('file 形态只凭文件名 → unknown（浏览器读不到路径）', async () => {
    expect(await verifyVersion(version({ locator: { kind: 'file', name: 'a.png' } }))).toBe(
      'unknown',
    );
  });

  it('句柄可达 → valid', async () => {
    rememberHandle('h1', readable);
    expect(await verifyVersion(version({ locator: { kind: 'handle', id: 'h1' } }))).toBe('valid');
  });

  it('句柄被移动/删除 → missing', async () => {
    rememberHandle('h2', revoked);
    expect(await verifyVersion(version({ locator: { kind: 'handle', id: 'h2' } }))).toBe('missing');
  });

  it('句柄未被登记（刷新后会话结束）→ unknown', async () => {
    expect(await verifyVersion(version({ locator: { kind: 'handle', id: 'nope' } }))).toBe(
      'unknown',
    );
  });
});

describe('verifyPickedFile', () => {
  it('无 integrity 记录时拒绝判定', async () => {
    expect(await verifyPickedFile(version({}), new File(['x'], 'a.png'))).toBe(false);
  });

  it('文件名不符直接失败', async () => {
    const v = version({
      locator: { kind: 'file', name: 'a.png' },
      integrity: { size: 1 },
    });
    expect(await verifyPickedFile(v, new File(['x'], 'b.png'))).toBe(false);
  });

  it('文件名与内容都相符 → 通过', async () => {
    const file = new File(['x'], 'a.png');
    const v = version({
      locator: { kind: 'file', name: 'a.png' },
      integrity: { size: file.size },
    });
    expect(await verifyPickedFile(v, file)).toBe(true);
  });
});
