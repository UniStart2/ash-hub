// 音频裁剪参数与 ffmpeg 命令构造（纯函数，可单测）。
// 语义统一走滤镜图：atrim + asetpts + volume + afade，
// 不用 -ss/-to —— 滤镜链里时间轴从 0 起算，淡入淡出的起点才不会漂。

export interface AudioTrim {
  /** 秒 */
  start: number;
  end: number;
  /** 1 = 原始音量 */
  gain: number;
  fadeIn: number;
  fadeOut: number;
}

export interface LoopPoints {
  start: number;
  end: number;
}

export interface AudioFormat {
  key: 'wav' | 'mp3' | 'ogg' | 'm4a';
  label: string;
  ext: string;
  codec: string;
  extra: string[];
}

export const AUDIO_FORMATS: AudioFormat[] = [
  { key: 'wav', label: 'WAV', ext: 'wav', codec: 'pcm_s16le', extra: [] },
  { key: 'mp3', label: 'MP3', ext: 'mp3', codec: 'libmp3lame', extra: ['-b:a', '192k'] },
  { key: 'ogg', label: 'OGG', ext: 'ogg', codec: 'libvorbis', extra: ['-q:a', '5'] },
  { key: 'm4a', label: 'M4A', ext: 'm4a', codec: 'aac', extra: ['-b:a', '192k'] },
];

export function audioFormatOf(key: AudioFormat['key']): AudioFormat {
  return AUDIO_FORMATS.find((f) => f.key === key) ?? AUDIO_FORMATS[0];
}

/** 区间夹取：start ≥ 0，end ≤ 时长，且至少保留 0.05 秒，避免产出空文件 */
export function clampRange(
  start: number,
  end: number,
  duration: number,
): { start: number; end: number } {
  const safeDuration = Math.max(0, duration);
  const s = Math.min(Math.max(0, start), Math.max(0, safeDuration - 0.05));
  const e = Math.min(Math.max(s + 0.05, end), safeDuration);
  return { start: Number(s.toFixed(3)), end: Number(e.toFixed(3)) };
}

/** 淡入淡出总和不得超过区间长度的一半，否则两端会互相吃掉 */
export function clampFades(trim: AudioTrim): { fadeIn: number; fadeOut: number } {
  const span = Math.max(0.05, trim.end - trim.start);
  const budget = span / 2;
  return {
    fadeIn: Number(Math.min(Math.max(0, trim.fadeIn), budget).toFixed(3)),
    fadeOut: Number(Math.min(Math.max(0, trim.fadeOut), budget).toFixed(3)),
  };
}

/** 秒数格式：去掉无意义的尾随零（1.500 → 1.5），保持 argv 稳定可断言 */
function sec(value: number): string {
  return String(Number(value.toFixed(3)));
}

/** 生成 -af 的滤镜图；无任何改动时返回空串（交由调用方省略该参数） */
export function audioFilterGraph(trim: AudioTrim): string {
  const span = trim.end - trim.start;
  const { fadeIn, fadeOut } = clampFades(trim);
  const parts = [`atrim=start=${trim.start}:end=${trim.end}`, 'asetpts=PTS-STARTPTS'];
  if (trim.gain !== 1) parts.push(`volume=${trim.gain.toFixed(2)}`);
  if (fadeIn > 0) parts.push(`afade=t=in:st=0:d=${sec(fadeIn)}`);
  if (fadeOut > 0) parts.push(`afade=t=out:st=${sec(span - fadeOut)}:d=${sec(fadeOut)}`);
  return parts.join(',');
}

export function audioArgs(options: {
  inputName: string;
  outputName: string;
  trim: AudioTrim;
  format: AudioFormat;
}): string[] {
  const graph = audioFilterGraph(options.trim);
  return [
    '-i',
    options.inputName,
    '-af',
    graph,
    '-vn',
    '-c:a',
    options.format.codec,
    ...options.format.extra,
    options.outputName,
  ];
}

export interface LoopSidecar {
  format: 'ash-hub-audio-loop@1';
  unit: 'seconds';
  /** 裁剪后产物的时长 */
  duration: number;
  loopStart: number;
  loopEnd: number;
}

/**
 * 循环点 sidecar：坐标相对**产物**（裁剪后的时间轴），
 * 与引擎里直接播这段音频的行为一致，不需要用户再做偏移换算。
 */
export function buildLoopSidecar(trim: AudioTrim, loop: LoopPoints): LoopSidecar {
  const span = Number((trim.end - trim.start).toFixed(3));
  const start = Number(Math.min(Math.max(0, loop.start), span).toFixed(3));
  const end = Number(Math.min(Math.max(start + 0.01, loop.end), span).toFixed(3));
  return {
    format: 'ash-hub-audio-loop@1',
    unit: 'seconds',
    duration: span,
    loopStart: start,
    loopEnd: end,
  };
}

/** 波形峰值抽样：每桶取绝对值最大，等分归桶，返回 0..1 */
export function computePeaks(samples: Float32Array, buckets: number): number[] {
  const count = Math.max(1, Math.floor(buckets));
  if (samples.length === 0) return new Array(count).fill(0);
  const size = samples.length / count;
  const peaks: number[] = [];
  for (let bucket = 0; bucket < count; bucket += 1) {
    const from = Math.floor(bucket * size);
    const to = Math.min(samples.length, Math.max(from + 1, Math.floor((bucket + 1) * size)));
    let peak = 0;
    for (let i = from; i < to; i += 1) {
      const value = Math.abs(samples[i]);
      if (value > peak) peak = value;
    }
    peaks.push(Number(peak.toFixed(4)));
  }
  return peaks;
}
