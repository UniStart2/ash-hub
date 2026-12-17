import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import {
  commandsForScope,
  matchShortcut,
  paletteSearchSource,
  setCommands,
  provideShellHandlers,
  resetCommandContextForTest,
  type CommandContext,
} from './commands';

const baseContext = (over: Partial<CommandContext> = {}): CommandContext => ({
  scope: 'discover',
  noun: '站点',
  focusSearch: vi.fn(),
  clearSearch: () => false,
  hasFilters: () => false,
  resetFilters: vi.fn(),
  toggleFav: vi.fn(),
  random: vi.fn(),
  closeTransient: vi.fn(),
  extras: () => [],
  ...over,
});

beforeEach(() => {
  resetCommandContextForTest();
  provideShellHandlers({ openPalette: vi.fn(), openHelp: vi.fn() });
});

describe('共用语义的键跨模块复用', () => {
  it('发现域与素材库用同一个命令 id 和键位，只有宾语不同', async () => {
    setCommands(baseContext());
    await nextTick();
    const discover = commandsForScope().filter((c) =>
      ['focus-search', 'toggle-fav', 'random'].includes(c.id),
    );
    const discoverRandom = discover.find((c) => c.id === 'random');

    resetCommandContextForTest();
    setCommands(baseContext({ scope: 'library', noun: '素材' }));
    await nextTick();
    const library = commandsForScope().filter((c) =>
      ['focus-search', 'toggle-fav', 'random'].includes(c.id),
    );
    const libraryRandom = library.find((c) => c.id === 'random');

    expect(discover.map((c) => c.id).sort()).toEqual(library.map((c) => c.id).sort());
    expect(discover.map((c) => c.shortcut)).toEqual(library.map((c) => c.shortcut));
    expect(discoverRandom?.label).toBe('随机打开一个站点');
    expect(libraryRandom?.label).toBe('随机打开一个素材');
  });

  it('执行共用命令时调用当前模块的实现，不会串到另一个模块', async () => {
    const discoverRandom = vi.fn();
    const libraryRandom = vi.fn();
    setCommands(baseContext({ random: discoverRandom }));
    await nextTick();
    matchShortcut('r')?.run();
    expect(discoverRandom).toHaveBeenCalledTimes(1);

    resetCommandContextForTest();
    setCommands(baseContext({ scope: 'library', random: libraryRandom }));
    await nextTick();
    matchShortcut('r')?.run();
    expect(libraryRandom).toHaveBeenCalledTimes(1);
    expect(discoverRandom).toHaveBeenCalledTimes(1);
  });
});

describe('模块私有键不越界', () => {
  it('发现域的 G/L 在素材库不可用', async () => {
    setCommands(
      baseContext({
        extras: () => [
          {
            id: 'view-grid',
            label: '切换到网格视图',
            icon: 'G',
            scope: 'discover',
            shortcut: 'G',
            available: true,
            run: vi.fn(),
          },
        ],
      }),
    );
    await nextTick();
    expect(matchShortcut('g')?.id).toBe('view-grid');

    resetCommandContextForTest();
    setCommands(baseContext({ scope: 'library' }));
    await nextTick();
    expect(matchShortcut('g')).toBeNull();
  });

  it('素材库的 E 在发现域不存在', async () => {
    setCommands(
      baseContext({
        scope: 'library',
        extras: () => [
          {
            id: 'edit-current',
            label: '编辑当前素材',
            icon: 'E',
            scope: 'library',
            shortcut: 'E',
            available: true,
            run: vi.fn(),
          },
        ],
      }),
    );
    await nextTick();
    expect(matchShortcut('e')?.id).toBe('edit-current');

    resetCommandContextForTest();
    setCommands(baseContext());
    await nextTick();
    expect(matchShortcut('e')).toBeNull();
  });
});

describe('不可用的命令：按键不响应，也没有可执行入口', () => {
  it('available=false 时 matchShortcut 返回 null', async () => {
    const run = vi.fn();
    setCommands(
      baseContext({
        scope: 'library',
        extras: () => [
          {
            id: 'edit-current',
            label: '编辑当前素材',
            icon: 'E',
            scope: 'library',
            shortcut: 'E',
            available: false,
            hint: '先打开一个素材',
            run,
          },
        ],
      }),
    );
    await nextTick();
    expect(matchShortcut('e')).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });

  it('不可用条目仍出现在命令表里（面板灰显），并带原因', async () => {
    setCommands(
      baseContext({
        scope: 'library',
        extras: () => [
          {
            id: 'edit-current',
            label: '编辑当前素材',
            icon: 'E',
            scope: 'library',
            shortcut: 'E',
            available: false,
            hint: '先打开一个素材',
            run: vi.fn(),
          },
        ],
      }),
    );
    await nextTick();
    const item = commandsForScope().find((c) => c.id === 'edit-current');
    expect(item).toBeTruthy();
    expect(item?.available).toBe(false);
    expect(item?.hint).toBe('先打开一个素材');
  });

  it('作用于浮层的命令标 inLayer，页面级命令不标', async () => {
    const mk = (id: string, shortcut: string, inLayer?: boolean) => ({
      id,
      label: id,
      icon: id,
      scope: 'library' as const,
      shortcut,
      inLayer,
      available: true,
      run: vi.fn(),
    });
    setCommands(
      baseContext({
        scope: 'library',
        extras: () => [mk('edit-current', 'E', true), mk('view-grid', 'G')],
      }),
    );
    await nextTick();
    expect(matchShortcut('e')?.inLayer).toBe(true);
    expect(matchShortcut('g')?.inLayer).toBeUndefined();
    // 共用的页面级命令不带 inLayer：浮层打开时必须让路
    expect(matchShortcut('s')?.inLayer).toBeUndefined();
    expect(matchShortcut('/')?.inLayer).toBeUndefined();
  });

  it('「清空筛选」在无条件时不可用', async () => {
    setCommands(baseContext({ hasFilters: () => false }));
    await nextTick();
    expect(commandsForScope().find((c) => c.id === 'reset')?.available).toBe(false);
  });
});

describe('应用级命令与搜索源', () => {
  it('Ctrl/Cmd+K 与 ? 在任何模块都可用', async () => {
    setCommands(baseContext());
    await nextTick();
    const ids = commandsForScope().map((c) => c.id);
    expect(ids).toContain('open-palette');
    expect(ids).toContain('open-help');
    expect(matchShortcut('open-palette')).toBeNull(); // 组合键由 dispatcher 单独处理
  });

  it('「打开命令面板」不进面板动作区（自指），但保留在帮助列表', async () => {
    setCommands(baseContext());
    await nextTick();
    const item = commandsForScope().find((c) => c.id === 'open-palette');
    expect(item).toBeTruthy();
    expect(item?.showInPalette).toBe(false);
    expect(item?.shortcut).toBe('Ctrl/Cmd+K');
    // 其余命令默认进动作区
    expect(commandsForScope().find((c) => c.id === 'toggle-fav')?.showInPalette).toBeUndefined();
  });

  it('没有模块上下文时只剩应用级命令', async () => {
    const ids = commandsForScope().map((c) => c.id);
    expect(ids).toEqual(['open-palette', 'open-help']);
    expect(paletteSearchSource('a')).toEqual([]);
  });

  it('搜索源由模块提供（发现域给站点）', async () => {
    setCommands(
      baseContext({
        searchItems: (q) =>
          q === 'kenney' ? [{ id: 'u1', label: 'Kenney', hint: 'kenney.nl', run: vi.fn() }] : [],
      }),
    );
    await nextTick();
    expect(paletteSearchSource('kenney')).toHaveLength(1);
    expect(paletteSearchSource('other')).toHaveLength(0);
  });
});
