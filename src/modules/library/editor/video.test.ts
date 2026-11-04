import { describe, expect, it } from 'vitest';
import { clampTrim, coverArgs, videoArgs, videoFormatOf } from './video';

describe('clampTrim', () => {
  it('夹到时长内且至少 0.1 秒', () => {
    expect(clampTrim(-2, 100, 10)).toEqual({ start: 0, end: 10 });
    expect(clampTrim(9.95, 10, 10)).toEqual({ start: 9.9, end: 10 });
  });
});

describe('videoArgs', () => {
  it('输入侧 seek + 输出侧限长，MP4 走 x264/aac', () => {
    const args = videoArgs({
      inputName: 'in.mov',
      outputName: 'out.mp4',
      start: 1.5,
      end: 4,
      format: videoFormatOf('mp4'),
    });
    expect(args.slice(0, 6)).toEqual(['-ss', '1.50', '-i', 'in.mov', '-t', '2.50']);
    expect(args).toContain('libx264');
    expect(args).toContain('aac');
    expect(args[args.length - 1]).toBe('out.mp4');
  });

  it('WebM 走 vp9/opus', () => {
    const args = videoArgs({
      inputName: 'in.mp4',
      outputName: 'out.webm',
      start: 0,
      end: 2,
      format: videoFormatOf('webm'),
    });
    expect(args).toContain('libvpx-vp9');
    expect(args).toContain('libopus');
  });

  it('区间为零时保底 0.1 秒，不产出空文件', () => {
    const args = videoArgs({
      inputName: 'a.mp4',
      outputName: 'b.mp4',
      start: 2,
      end: 2,
      format: videoFormatOf('mp4'),
    });
    expect(args[5]).toBe('0.10');
  });
});

describe('coverArgs', () => {
  it('取指定时刻单帧 PNG', () => {
    expect(coverArgs({ inputName: 'in.mp4', outputName: 'cover.png', time: 2.345 })).toEqual([
      '-ss',
      '2.35',
      '-i',
      'in.mp4',
      '-frames:v',
      '1',
      '-q:v',
      '2',
      'cover.png',
    ]);
  });

  it('负时间归零', () => {
    expect(coverArgs({ inputName: 'a.mp4', outputName: 'c.png', time: -3 })[1]).toBe('0.00');
  });
});
