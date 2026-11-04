// 本地文件导入（P3 试装，会话内）。源文件不持久化：
// 关闭页面即失效，句柄持久化属 P4。本地文件同时解决 canvas 跨域污染问题。

export type SourceKind = 'image' | 'audio' | 'video' | 'other';

export interface LocalSource {
  file: File;
  kind: SourceKind;
  /** 供 <img>/<video>/<audio> 使用；释放时必须 revoke，否则泄漏整份文件 */
  objectUrl: string;
}

/** 渲染所需的最小能力，避免依赖 DOM lib 是否声明了 File System Access */
interface OpenFilePickerWindow {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{ getFile(): Promise<File> }[]>;
}

const ACCEPT = {
  description: '图片 / 音频 / 视频',
  accept: {
    'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
    'audio/*': ['.wav', '.mp3', '.ogg'],
    'video/*': ['.mp4', '.webm', '.mov'],
  },
};

const IMAGE_ACCEPT = {
  description: '图片',
  accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif'] },
};

export function kindOf(file: File): SourceKind {
  const [group] = file.type.split('/');
  return group === 'image' || group === 'audio' || group === 'video' ? group : 'other';
}

export function sourceFromFile(file: File): LocalSource {
  return { file, kind: kindOf(file), objectUrl: URL.createObjectURL(file) };
}

export function releaseSource(source: LocalSource): void {
  URL.revokeObjectURL(source.objectUrl);
}

// 浏览器底线：本文件用到 Promise.withResolvers（ES2024，Safari 17.4+ / Chrome 119+）。
// 降级 input 通道正是 Safari 用户走的路，因此该路径要求 Safari ≥ 17.4；
// 若将来要支持更老版本，这里换回 executor 写法或加 polyfill，别让兜底路径先崩。
function pickViaInput(): Promise<File | null> {
  const { promise, resolve } = Promise.withResolvers<File | null>();
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*,audio/*,video/*';
  input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
  // 新版浏览器支持 cancel 事件；旧版靠 change 不触发时静默挂起（不阻塞 UI）
  input.addEventListener('cancel', () => resolve(null), { once: true });
  input.click();
  return promise;
}

type OpenPicker = NonNullable<OpenFilePickerWindow['showOpenFilePicker']>;

/** 取消返回 null；权限等其他错误退化到 input，不让用户白点一次 */
async function pickWithFallback(picker: OpenPicker): Promise<File | null> {
  try {
    const [picked] = await picker({ multiple: false, types: [ACCEPT] });
    return picked ? await picked.getFile() : null;
  } catch (err) {
    if ((err as Error).name === 'AbortError') return null;
    return pickViaInput();
  }
}

/** 只取 File（重新校验等场景不需要 objectUrl，避免泄漏） */
export async function pickFile(): Promise<File | null> {
  const picker = (window as unknown as OpenFilePickerWindow).showOpenFilePicker;
  return picker ? await pickWithFallback(picker) : await pickViaInput();
}

/** 选择本地文件；用户取消返回 null。优先 File System Access，降级为隐藏 input。 */
export async function pickSource(): Promise<LocalSource | null> {
  const file = await pickFile();
  return file ? sourceFromFile(file) : null;
}

function pickManyViaInput(): Promise<File[]> {
  const { promise, resolve } = Promise.withResolvers<File[]>();
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = 'image/*';
  input.addEventListener('change', () => resolve(Array.from(input.files ?? [])), { once: true });
  input.addEventListener('cancel', () => resolve([]), { once: true });
  input.click();
  return promise;
}

/** 多选图片（精灵表素材）。取消返回空数组。 */
export async function pickImages(): Promise<File[]> {
  const picker = (window as unknown as OpenFilePickerWindow).showOpenFilePicker;
  if (!picker) return await pickManyViaInput();
  try {
    const handles = await picker({ multiple: true, types: [IMAGE_ACCEPT] });
    return await Promise.all(handles.map((handle) => handle.getFile()));
  } catch (err) {
    if ((err as Error).name === 'AbortError') return [];
    return await pickManyViaInput();
  }
}
