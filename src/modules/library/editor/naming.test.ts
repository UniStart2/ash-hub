import { describe, expect, it } from 'vitest';
import { dedupeName, exportName } from './naming';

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
