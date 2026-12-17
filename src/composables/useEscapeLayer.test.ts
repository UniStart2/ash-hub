import { afterEach, expect, it } from 'vitest';
import { hasEscapeLayer, pushEscapeLayer, resetEscapeLayersForTest } from './useEscapeLayer';

const pressEscape = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

afterEach(() => resetEscapeLayersForTest());

it('只有一个处理者时，Esc 直接交给它', () => {
  let closed = 0;
  pushEscapeLayer(() => (closed += 1));
  pressEscape();
  expect(closed).toBe(1);
});

it('多层叠加时只关最上层（预览 → 处理 的一次 Esc 不能关两层）', () => {
  const order: string[] = [];
  pushEscapeLayer(() => order.push('preview'));
  pushEscapeLayer(() => order.push('media'));
  pressEscape();
  expect(order).toEqual(['media']);
});

it('最上层注销后，Esc 回落到下一层', () => {
  const order: string[] = [];
  pushEscapeLayer(() => order.push('preview'));
  const popMedia = pushEscapeLayer(() => order.push('media'));
  popMedia();
  pressEscape();
  expect(order).toEqual(['preview']);
});

it('注销非栈顶的层不会让别的层越位', () => {
  const order: string[] = [];
  const popPreview = pushEscapeLayer(() => order.push('preview'));
  pushEscapeLayer(() => order.push('media'));
  popPreview();
  pressEscape();
  expect(order).toEqual(['media']);
});

it('没有浮层时 Esc 不拦截（交给全局快捷键清理搜索）', () => {
  const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
  window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
  expect(hasEscapeLayer()).toBe(false);
});

it('有浮层时 defaultPrevented，避免浏览器把 Esc 当作退出全屏等默认行为', () => {
  pushEscapeLayer(() => undefined);
  const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
  window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(hasEscapeLayer()).toBe(true);
});
