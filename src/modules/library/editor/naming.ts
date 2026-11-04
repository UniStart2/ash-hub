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
 * 新版本 tag：在现有最高的 `vMAJOR.MINOR` 上递增 minor（v2.0 → v2.1）。
 * P3 的编辑产物只升 minor——major 留给「破坏性重制」，没有该语义时不乱跳。
 * 无可用形态时从 v1.0 起。
 */
export function nextTag(tags: string[]): string {
  let best: { major: number; minor: number } | null = null;
  for (const tag of tags) {
    const matched = /^v(\d+)\.(\d+)$/.exec(tag.trim());
    if (!matched) continue;
    const major = Number(matched[1]);
    const minor = Number(matched[2]);
    if (!best || major > best.major || (major === best.major && minor > best.minor)) {
      best = { major, minor };
    }
  }
  return best ? `v${best.major}.${best.minor + 1}` : 'v1.0';
}

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'weba',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'model/gltf+json': 'gltf',
  'model/gltf-binary': 'glb',
};

/**
 * 文件扩展名。MIME 子类型不能直接当扩展名——`model/gltf+json` 的 `+json` 是结构化后缀，
 * 拼进文件名会得到 `x.gltf+json`。优先级：URL 路径 > MIME 白名单 > 声明的 format。
 */
export function extensionFor(url: string | null, format: string, mime: string): string {
  if (url) {
    try {
      const matched = /\.([a-z0-9]{2,6})$/i.exec(new URL(url).pathname);
      if (matched) return matched[1].toLowerCase();
    } catch {
      // 非法 URL 忽略，走后面的兜底
    }
  }
  const fromMime = MIME_EXT[mime.split(';')[0].trim().toLowerCase()];
  if (fromMime) return fromMime;
  return format.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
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
