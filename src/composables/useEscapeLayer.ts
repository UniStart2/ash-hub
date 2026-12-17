// Esc 的层级归属：浮层可以叠（预览 → 编辑器 → 音视频处理 → 游戏向导出），
// 每层各自监听 window 会导致一次 Esc 把整摞关掉，因此改由单一分发器只通知最上层。
//
// 用 push/pop 而不是组件里塞「上层存在时让路」的判断：后者每加一层就要改一遍所有层。

import { onMounted, onUnmounted } from 'vue';

type Handler = () => void;

const layers: Handler[] = [];
let installed = false;

function dispatch(event: KeyboardEvent) {
  if (event.key !== 'Escape') return;
  const top = layers[layers.length - 1];
  if (!top) return;
  event.preventDefault();
  top();
}

function install() {
  if (installed) return;
  installed = true;
  window.addEventListener('keydown', dispatch);
}

/** 注册一层：返回注销函数。只有栈顶会收到 Esc。 */
export function pushEscapeLayer(handler: Handler): () => void {
  install();
  layers.push(handler);
  return () => {
    const index = layers.lastIndexOf(handler);
    if (index > -1) layers.splice(index, 1);
  };
}

/** 有浮层打开时，全局快捷键（含 Esc 清空搜索/筛选）必须让路 */
export function hasEscapeLayer(): boolean {
  return layers.length > 0;
}

/** 组件内使用：挂载时入栈，卸载时出栈 */
export function useEscapeLayer(handler: Handler): void {
  let unsubscribe: (() => void) | null = null;
  onMounted(() => {
    unsubscribe = pushEscapeLayer(handler);
  });
  onUnmounted(() => {
    unsubscribe?.();
    unsubscribe = null;
  });
}

/** 仅供单测：清空栈，避免用例互相污染 */
export function resetEscapeLayersForTest(): void {
  layers.length = 0;
}
