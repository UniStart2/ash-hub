// 唯一的全局按键入口：匹配 → 执行。组件不再各自 window.addEventListener。
//
// 顺序即优先级：
//   Ctrl/Cmd+K      命令面板（浮层里也能开）
//   面板已开        交给面板自己处理（它内部绑定 Esc/↑↓/Enter）
//   有浮层          只放行 inLayer 命令（作用于浮层本身），页面级命令让路
//   输入框聚焦      单键快捷键不触发
//   Esc             级联：清搜索 → 清筛选 → 关瞬态浮层
//   其他单键        在命令表里查（作用域 + 可用性都满足才执行）

import { onMounted, onUnmounted } from 'vue';
import { clearSearchOnly, commands, escapeCascade, matchShortcut } from './commands';
import { hasEscapeLayer } from './useEscapeLayer';

export function useHotkeyDispatcher(deps: {
  paletteVisible: () => boolean;
  openPalette: () => void;
}) {
  function onKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      deps.openPalette();
      return;
    }

    if (deps.paletteVisible()) return;

    const tag = document.activeElement?.tagName ?? '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA';

    if (e.key === 'Escape') {
      if (isTyping) {
        // 输入框内第一次 Esc 只清本次输入（保留焦点，与原型一致），没东西可清才退焦并继续级联
        if (clearSearchOnly()) return;
        (document.activeElement as HTMLElement | null)?.blur();
      }
      escapeCascade();
      return;
    }

    if (isTyping) return;

    const item = matchShortcut(e.key);
    if (!item) return;
    // 浮层打开时只放行作用于浮层本身的命令（E / 裁剪这类），其余是被遮住的页面级动作
    if (hasEscapeLayer() && !item.inLayer) return;
    e.preventDefault();
    item.run();
  }

  onMounted(() => window.addEventListener('keydown', onKeydown));
  onUnmounted(() => window.removeEventListener('keydown', onKeydown));
}

/** 供帮助面板展示：只列当前模块可见的命令 */
export function visibleCommands() {
  return commands.value;
}
