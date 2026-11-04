const ILLEGAL = /[\\/:*?"<>|]/g;

const pad = (n: number) => String(n).padStart(2, '0');

/** 文件名清洗：非法字符与控制字符一并去掉，截断 120 */
function sanitize(name: string): string {
  return Array.from(name.replace(ILLEGAL, '_'))
    .filter((ch) => ch.charCodeAt(0) > 31)
    .join('')
    .trim()
    .slice(0, 120);
}

/**
 * 导出文件名：`{名称}_{版本tag}_{YYYYMMDD-HHmmss}.{ext}`
 * 时间戳无冒号（文件系统安全），字典序即时间序（docs/specs/p3-asset-editor.md「导出命名」）。
 */
export function exportName(
  baseName: string,
  tag: string,
  ext: string,
  date: Date = new Date(),
): string {
  const safe = sanitize(baseName) || 'asset';
  const stamp =
    [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('') +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${safe}_${sanitize(tag)}_${stamp}.${ext.replace(/^\./, '')}`;
}

/**
 * 批量导出同名去重：首次出现原样返回，之后追加 -2、-3。
 * 时间戳已使冲突罕见，此为兜底规则（有单测保证确定性）。
 */
export function dedupeName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let i = 2; ; i += 1) {
    const candidate = `${stem}-${i}${ext}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
}
