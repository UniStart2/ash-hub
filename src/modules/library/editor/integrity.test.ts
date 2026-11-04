import { describe, expect, it } from 'vitest';
import { buildIntegrity, matchesIntegrity, SHA256_MAX_BYTES, sha256Hex } from './integrity';

const text = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

describe('sha256Hex', () => {
  it('对 "abc" 产出标准向量', async () => {
    expect(await sha256Hex(text('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('buildIntegrity', () => {
  const fakeBlob = (size: number): Blob =>
    ({ size, arrayBuffer: async () => new ArrayBuffer(0) }) as Blob;

  it('小文件记录 size + sha256', async () => {
    const integrity = await buildIntegrity(new Blob(['abc']));
    expect(integrity.size).toBe(3);
    expect(integrity.sha256).toHaveLength(64);
  });

  it('超过阈值只记 size（省掉整块读入）', async () => {
    const integrity = await buildIntegrity(fakeBlob(SHA256_MAX_BYTES + 1));
    expect(integrity).toEqual({ size: SHA256_MAX_BYTES + 1 });
  });
});

describe('matchesIntegrity', () => {
  it('size 不符直接为假', async () => {
    const a = await buildIntegrity(new Blob(['abc']));
    expect(await matchesIntegrity(new Blob(['abcd']), a)).toBe(false);
  });

  it('有 sha256 时比对内容：同内容为真，等长异内容为假', async () => {
    const baseline = await buildIntegrity(new Blob(['abc']));
    expect(await matchesIntegrity(new Blob(['abc']), baseline)).toBe(true);
    expect(await matchesIntegrity(new Blob(['abd']), baseline)).toBe(false);
  });

  it('无 sha256（超阈值产物）时只能按 size 判定', async () => {
    const onlySize = { size: 3 };
    expect(await matchesIntegrity(new Blob(['xyz']), onlySize)).toBe(true);
  });
});
