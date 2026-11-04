import { describe, expect, it } from 'vitest';
import { dedupeName, exportName, extensionFor, nextTag } from './naming';

const at = new Date(2026, 10, 4, 20, 51, 30);

describe('exportName', () => {
  it('按 {名称}_{tag}_{YYYYMMDD-HHmmss}.{ext} 组装', () => {
    expect(exportName('灌灌', 'v2.0', 'png', at)).toBe('灌灌_v2.0_20261104-205130.png');
  });

  it('清洗路径分隔符与控制字符，扩展名去点', () => {
    expect(exportName('a/b:c*d', 'v1.0', '.webp', at)).toBe('a_b_c_d_v1.0_20261104-205130.webp');
  });

  it('空名回落 asset，超长截断到 120', () => {
    expect(exportName('   ', 'v1.0', 'png', at)).toBe('asset_v1.0_20261104-205130.png');
    expect(exportName('x'.repeat(200), 'v1.0', 'png', at)).toHaveLength(
      120 + '_v1.0_20261104-205130.png'.length,
    );
  });
});

describe('dedupeName', () => {
  it('首次原样返回，重复追加 -2、-3 且保留扩展名', () => {
    const used = new Set<string>();
    expect(dedupeName('a.png', used)).toBe('a.png');
    expect(dedupeName('a.png', used)).toBe('a-2.png');
    expect(dedupeName('a.png', used)).toBe('a-3.png');
  });

  it('无扩展名时直接追加序号', () => {
    const used = new Set<string>(['atlas']);
    expect(dedupeName('atlas', used)).toBe('atlas-2');
  });
});

describe('nextTag', () => {
  it('在最高 minor 上递增', () => {
    expect(nextTag(['v1.0', 'v2.0', 'v1.11'])).toBe('v2.1');
    expect(nextTag(['v2.3'])).toBe('v2.4');
  });

  it('空列表从 v1.0 起', () => {
    expect(nextTag([])).toBe('v1.0');
  });

  it('忽略非 vMAJOR.MINOR 形态', () => {
    expect(nextTag(['draft', 'v1', 'v1.0.2', 'v3.1'])).toBe('v3.2');
  });
});

describe('extensionFor', () => {
  it('URL 路径扩展名优先（避免 MIME 的 +号后缀泄漏进文件名）', () => {
    expect(extensionFor('https://x.test/a/DamagedHelmet.gltf', 'GLB', 'model/gltf+json')).toBe(
      'gltf',
    );
  });

  it('带查询串的 URL 仍能取到扩展名', () => {
    expect(extensionFor('https://x.test/p.png?w=1200', 'PNG', 'image/png')).toBe('png');
  });

  it('无 URL 时回落到 MIME 白名单', () => {
    expect(extensionFor(null, 'MP4', 'video/mp4')).toBe('mp4');
    expect(extensionFor(null, 'WAV', 'audio/wav')).toBe('wav');
    expect(extensionFor(null, 'GLB', 'model/gltf-binary')).toBe('glb');
  });

  it('未知 MIME 时回落到声明的 format', () => {
    expect(extensionFor(null, 'MOV', 'application/octet-stream')).toBe('mov');
  });

  it('全都没有时给 bin，不产出空扩展名', () => {
    expect(extensionFor(null, '', 'application/octet-stream')).toBe('bin');
  });
});
