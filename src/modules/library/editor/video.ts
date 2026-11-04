// 视频裁剪与转码参数（纯函数，可单测）。
// 用输入侧 -ss + 输出侧 -t：语义就是「从 X 起截 L 秒」，不依赖关键帧对齐。

export interface VideoFormat {
  key: 'mp4' | 'webm';
  label: string;
  ext: string;
  video: string[];
  audio: string[];
}

export const VIDEO_FORMATS: VideoFormat[] = [
  {
    key: 'mp4',
    label: 'MP4',
    ext: 'mp4',
    video: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p'],
    audio: ['-c:a', 'aac', '-b:a', '128k'],
  },
  {
    key: 'webm',
    label: 'WebM',
    ext: 'webm',
    // VP9 在 wasm 单线程下明显慢于 x264：UI 需提示，但格式仍提供（Web 端免专利）
    video: ['-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-row-mt', '1'],
    audio: ['-c:a', 'libopus', '-b:a', '96k'],
  },
];

export function videoFormatOf(key: VideoFormat['key']): VideoFormat {
  return VIDEO_FORMATS.find((f) => f.key === key) ?? VIDEO_FORMATS[0];
}

export function clampTrim(
  start: number,
  end: number,
  duration: number,
): { start: number; end: number } {
  const safeDuration = Math.max(0, duration);
  const s = Math.min(Math.max(0, start), Math.max(0, safeDuration - 0.1));
  const e = Math.min(Math.max(s + 0.1, end), safeDuration);
  return { start: Number(s.toFixed(2)), end: Number(e.toFixed(2)) };
}

export function videoArgs(options: {
  inputName: string;
  outputName: string;
  start: number;
  end: number;
  format: VideoFormat;
}): string[] {
  const length = Math.max(0.1, options.end - options.start).toFixed(2);
  return [
    '-ss',
    options.start.toFixed(2),
    '-i',
    options.inputName,
    '-t',
    length,
    ...options.format.video,
    ...options.format.audio,
    '-movflags',
    '+faststart',
    options.outputName,
  ];
}

/** 封面帧：取指定时刻 1 帧 PNG */
export function coverArgs(options: {
  inputName: string;
  outputName: string;
  time: number;
}): string[] {
  return [
    '-ss',
    Math.max(0, options.time).toFixed(2),
    '-i',
    options.inputName,
    '-frames:v',
    '1',
    '-q:v',
    '2',
    options.outputName,
  ];
}
