// 快捷键 = 命令表的一条记录：键位、作用域、是否可用、动作。
//
// 三条规则（来自产品决策）：
//   1. 语义相同的动作跨模块复用同一个 id 与键位，实现只写一份（经 CommandContext 注入）
//   2. 语义不同的键归模块私有（scope 是该模块），换模块即失效
//   3. 当前页面不可用的命令：按键不响应，命令面板里也不能被选中
//
// 「不可用」只有一处判定（available）：键盘与面板共用，杜绝两边各判一次而漂移。

import { computed, onUnmounted, shallowRef } from 'vue';

export type CommandScope = 'app' | 'discover' | 'library';

/** 命令面板里的一行；available=false 时灰显且不可选中 */
export interface PaletteItem {
  id: string;
  label: string;
  icon: string;
  scope: CommandScope;
  shortcut?: string;
  available: boolean;
  /** available=false 的原因，面板里以灰字说明 */
  hint?: string;
  /**
   * 作用于浮层本身：浮层（预览等）打开时仍然生效。
   * 其余命令在浮层期间一律让路——它们操作的是被浮层遮住的页面。
   */
  inLayer?: boolean;
  /** 面板动作区是否列出；false 表示只在帮助列表出现（如「打开命令面板」自己） */
  showInPalette?: boolean;
  run: () => void;
}

/** 命令面板的二次搜索结果（发现域：站点） */
export interface PaletteSearchItem {
  id: string;
  label: string;
  hint: string;
  run: () => void;
}

/** 模块向快捷键系统暴露的能力；共用键全部经此实现，模块不重复写逻辑 */
export interface CommandContext {
  scope: 'discover' | 'library';
  /** 文案宾语：「随机打开一个站点 / 素材」 */
  noun: string;
  focusSearch: () => void;
  /** 返回是否真的清掉了内容（决定 Esc 是否继续向下传递） */
  clearSearch: () => boolean;
  hasFilters: () => boolean;
  resetFilters: () => void;
  toggleFav: () => void;
  random: () => void;
  /** Esc 的最后一站：关掉模块内瞬态浮层（如站点右键菜单） */
  closeTransient: () => void;
  /** 模块私有命令（发现域 G/L、素材库 E） */
  extras: () => PaletteItem[];
  /** 面板的二次搜索源（发现域用它搜站点） */
  searchItems?: (query: string) => PaletteSearchItem[];
}

interface ShellHandlers {
  openPalette: () => void;
  openHelp: () => void;
}

const moduleContext = shallowRef<CommandContext | null>(null);
let shellHandlers: ShellHandlers | null = null;

/** 注册（或替换）当前模块的上下文；模块卸载时必须由调用方清空 */
export function setCommands(ctx: CommandContext | null): void {
  moduleContext.value = ctx;
}

/** 模块在 setup 里调用：挂载即注册，卸载自动清空。只有当前显示的模块持有上下文 */
export function provideCommands(ctx: CommandContext): void {
  setCommands(ctx);
  onUnmounted(() => {
    if (moduleContext.value === ctx) moduleContext.value = null;
  });
}

/** 壳层注册命令面板入口（Ctrl/Cmd+K 与 ?） */
export function provideShellHandlers(handlers: ShellHandlers): void {
  shellHandlers = handlers;
}

/** 视图内的按钮/链接也能打开面板：与 Ctrl/Cmd+K 走同一入口 */
export function openPalette(mode: 'cmd' | 'help' = 'cmd'): void {
  if (mode === 'help') shellHandlers?.openHelp();
  else shellHandlers?.openPalette();
}

/** 所有命令：应用级 + 当前模块。available 已按当前状态求值 */
export const commands = computed<PaletteItem[]>(() => {
  const ctx = moduleContext.value;
  const shell: PaletteItem[] = [
    {
      id: 'open-palette',
      label: '命令面板',
      icon: '⌘',
      scope: 'app',
      shortcut: 'Ctrl/Cmd+K',
      available: true,
      // 已经在面板里了，再列「打开命令面板」是自指噪声；帮助列表里仍保留键位说明
      showInPalette: false,
      run: () => shellHandlers?.openPalette(),
    },
    {
      id: 'open-help',
      label: '快捷键帮助',
      icon: '?',
      scope: 'app',
      shortcut: '?',
      available: true,
      run: () => shellHandlers?.openHelp(),
    },
  ];
  if (!ctx) return shell;

  // 共用语义：发现域与素材库用同一 key/id，只有宾语不同
  const shared: PaletteItem[] = [
    {
      id: 'focus-search',
      label: '聚焦搜索',
      icon: '/',
      scope: 'app',
      shortcut: '/',
      available: true,
      run: () => ctx.focusSearch(),
    },
    {
      id: 'toggle-fav',
      label: '切换只看收藏',
      icon: '★',
      scope: 'app',
      shortcut: 'S',
      available: true,
      run: () => ctx.toggleFav(),
    },
    {
      id: 'random',
      label: `随机打开一个${ctx.noun}`,
      icon: '🎲',
      scope: 'app',
      shortcut: 'R',
      available: true,
      run: () => ctx.random(),
    },
    {
      id: 'reset',
      label: '清空所有筛选和搜索',
      icon: '×',
      scope: 'app',
      available: ctx.hasFilters(),
      hint: '当前没有筛选条件',
      run: () => ctx.resetFilters(),
    },
  ];

  return [...shared, ...shell, ...ctx.extras()];
});

/** 当前模块作用域内的命令（帮助列表按此分区展示） */
export function commandsForScope(): PaletteItem[] {
  const ctx = moduleContext.value;
  return commands.value.filter((c) => c.scope === 'app' || c.scope === ctx?.scope);
}

/** 按键 → 命令。作用域不符或不可用一律不匹配（键因此自然失效） */
export function matchShortcut(key: string): PaletteItem | null {
  const pressed = key.toLowerCase();
  return (
    commandsForScope().find(
      (c) => !!c.shortcut && c.available && c.shortcut.toLowerCase() === pressed,
    ) ?? null
  );
}

/** 仅清搜索（输入框内按 Esc 用）：返回本次是否真的清掉了内容 */
export function clearSearchOnly(): boolean {
  return moduleContext.value?.clearSearch() ?? false;
}

/** Esc 的级联：清搜索 → 清筛选 → 关模块瞬态浮层 */
export function escapeCascade(): void {
  const ctx = moduleContext.value;
  if (!ctx) return;
  if (ctx.clearSearch()) return;
  if (ctx.hasFilters()) {
    ctx.resetFilters();
    return;
  }
  ctx.closeTransient();
}

/** 面板搜索源（发现域提供站点；素材库暂无） */
export function paletteSearchSource(query: string) {
  return moduleContext.value?.searchItems?.(query) ?? [];
}

/** 仅供单测：重置模块上下文 */
export function resetCommandContextForTest(): void {
  moduleContext.value = null;
}
