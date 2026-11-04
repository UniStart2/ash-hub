import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { jsonBytes, zipFiles } from './package';

describe('zipFiles', () => {
  it('产出可解压的 zip，条目与内容一致', async () => {
    const blob = zipFiles([
      { name: 'atlas.png', data: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) },
      { name: 'atlas.json', data: jsonBytes({ format: 'ash-hub-spritesheet@1' }) },
    ]);
    expect(blob.type).toBe('application/zip');

    const buffer = new Uint8Array(await blob.arrayBuffer());
    expect([...buffer.slice(0, 2)]).toEqual([0x50, 0x4b]); // PK
    const unzipped = unzipSync(buffer);
    expect(Object.keys(unzipped).sort()).toEqual(['atlas.json', 'atlas.png']);
    expect([...unzipped['atlas.png']]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(JSON.parse(strFromU8(unzipped['atlas.json'])).format).toBe('ash-hub-spritesheet@1');
  });

  it('同名条目报错而不是静默覆盖', () => {
    expect(() =>
      zipFiles([
        { name: 'a.json', data: jsonBytes({ a: 1 }) },
        { name: 'a.json', data: jsonBytes({ a: 2 }) },
      ]),
    ).toThrow(/同名条目/);
  });
});

describe('jsonBytes', () => {
  it('UTF-8 编码且保留中文', () => {
    expect(strFromU8(jsonBytes({ name: '灌灌' }))).toContain('灌灌');
  });
});
