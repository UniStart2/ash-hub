import { describe, expect, it } from 'vitest';
import {
  audioArgs,
  audioFilterGraph,
  audioFormatOf,
  buildLoopSidecar,
  clampFades,
  clampRange,
  computePeaks,
} from './audio';

const trim = { start: 1, end: 3, gain: 1, fadeIn: 0, fadeOut: 0 };

describe('clampRange', () => {
  it('夹到时长内并至少保留 0.05 秒', () => {
    expect(clampRange(-1, 100, 5)).toEqual({ start: 0, end: 5 });
    expect(clampRange(4.99, 5, 5)).toEqual({ start: 4.95, end: 5 });
  });

  it('时长为 0 时不产出非法区间', () => {
    const result = clampRange(0, 1, 0);
    expect(result.start).toBe(0);
    expect(result.start).toBeLessThanOrEqual(result.end);
  });
});

describe('clampFades', () => {
  it('淡入淡出总和不超过区间一半', () => {
    expect(clampFades({ ...trim, fadeIn: 5, fadeOut: 5 })).toEqual({ fadeIn: 1, fadeOut: 1 });
  });

  it('负值归零', () => {
    expect(clampFades({ ...trim, fadeIn: -2, fadeOut: 0 })).toEqual({ fadeIn: 0, fadeOut: 0 });
  });
});

describe('audioFilterGraph', () => {
  it('总是先裁切并重置时间轴', () => {
    expect(audioFilterGraph(trim)).toBe('atrim=start=1:end=3,asetpts=PTS-STARTPTS');
  });

  it('增益与淡入淡出按顺序追加，淡出起点基于区间长度', () => {
    expect(audioFilterGraph({ start: 1, end: 3, gain: 1.5, fadeIn: 0.25, fadeOut: 0.5 })).toBe(
      'atrim=start=1:end=3,asetpts=PTS-STARTPTS,volume=1.50,afade=t=in:st=0:d=0.25,afade=t=out:st=1.5:d=0.5',
    );
  });
});

describe('audioArgs', () => {
  it('WAV 走 pcm_s16le，无码率参数', () => {
    const args = audioArgs({
      inputName: 'in.mp3',
      outputName: 'out.wav',
      trim,
      format: audioFormatOf('wav'),
    });
    expect(args).toEqual([
      '-i',
      'in.mp3',
      '-af',
      'atrim=start=1:end=3,asetpts=PTS-STARTPTS',
      '-vn',
      '-c:a',
      'pcm_s16le',
      'out.wav',
    ]);
  });

  it('MP3 带码率参数', () => {
    const args = audioArgs({
      inputName: 'in.wav',
      outputName: 'out.mp3',
      trim,
      format: audioFormatOf('mp3'),
    });
    expect(args).toContain('libmp3lame');
    expect(args).toContain('192k');
    expect(args[args.length - 1]).toBe('out.mp3');
  });
});

describe('buildLoopSidecar', () => {
  it('循环点相对产物时长并夹取', () => {
    const sidecar = buildLoopSidecar({ ...trim, start: 10, end: 14 }, { start: 1, end: 99 });
    expect(sidecar).toEqual({
      format: 'ash-hub-audio-loop@1',
      unit: 'seconds',
      duration: 4,
      loopStart: 1,
      loopEnd: 4,
    });
  });

  it('起点晚于终点时保底 0.01 秒', () => {
    expect(buildLoopSidecar(trim, { start: 1.5, end: 0.5 }).loopEnd).toBe(1.51);
  });
});

describe('computePeaks', () => {
  it('每桶取绝对值峰值，长度等于桶数', () => {
    const samples = new Float32Array([0, 0.5, -0.9, 0.1, 0.2, -0.3, 0.4, 0]);
    expect(computePeaks(samples, 4)).toEqual([0.5, 0.9, 0.3, 0.4]);
    expect(computePeaks(samples, 4)).toHaveLength(4);
  });

  it('空音频返回全零而不是报错', () => {
    expect(computePeaks(new Float32Array([]), 3)).toEqual([0, 0, 0]);
  });
});
