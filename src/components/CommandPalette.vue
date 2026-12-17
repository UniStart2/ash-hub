<script setup lang="ts">
// 命令面板：条目来自命令表（composables/commands.ts），组件本身不认识具体命令。
// 不可用的命令灰显且不可选中 —— 与键位失效共用同一个 available 判定。

import { computed, nextTick, ref, watch } from 'vue';
import { CircleHelp, Search } from 'lucide-vue-next';
import type { PaletteItem, PaletteSearchItem } from '../composables/commands';

const props = defineProps<{
  items: PaletteItem[];
  /** 二次搜索源（发现域：站点）；不提供则只有命令区 */
  searchItems?: (query: string) => PaletteSearchItem[];
}>();

/** 帮助模式下按作用域分组展示 */
const SCOPE_TITLE: Record<string, string> = {
  app: '通用',
  discover: '仅发现域',
  library: '仅素材库',
};

const visible = defineModel<boolean>({ required: true });
const mode = ref<'cmd' | 'help'>('cmd');
const query = ref('');
const activeIndex = ref(0);
const inputEl = ref<HTMLInputElement | null>(null);

/** 动作区：不列「打开命令面板」这类自指项（帮助区仍然列全部） */
const actionItems = computed(() => props.items.filter((c) => c.showInPalette !== false));

const filteredCommands = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return actionItems.value;
  return actionItems.value.filter((c) => c.label.toLowerCase().includes(q));
});

const matchedExtra = computed<PaletteSearchItem[]>(() => {
  const q = query.value.trim().toLowerCase();
  if (!q || !props.searchItems) return [];
  return props.searchItems(q).slice(0, 5);
});

/** 只有可用条目参与键盘选择；不可用的仍然显示（灰显 + 原因） */
const usableCommands = computed(() => filteredCommands.value.filter((c) => c.available));
const selectable = computed(() => usableCommands.value.length + matchedExtra.value.length);

const helpGroups = computed(() => {
  const groups: { title: string; rows: PaletteItem[] }[] = [];
  for (const [scope, title] of Object.entries(SCOPE_TITLE)) {
    const rows = props.items.filter((c) => c.scope === scope && c.shortcut);
    if (rows.length) groups.push({ title, rows });
  }
  return groups;
});

function open(nextMode: 'cmd' | 'help') {
  mode.value = nextMode;
  visible.value = true;
  query.value = '';
  activeIndex.value = 0;
  nextTick(() => inputEl.value?.focus());
}

/** 输入 ? 或 help 时切换到帮助模式（原型 handleCmdInput） */
function onInput() {
  const q = query.value.trim().toLowerCase();
  if (q === '?' || q === 'help') {
    mode.value = 'help';
    query.value = '';
  }
}

function selectableAt(index: number): (() => void) | null {
  const base = usableCommands.value;
  if (index < base.length) return base[index].run;
  const extra = matchedExtra.value[index - base.length];
  return extra ? extra.run : null;
}

function navigate(dir: 1 | -1) {
  if (mode.value === 'help' || selectable.value === 0) return;
  activeIndex.value = (activeIndex.value + dir + selectable.value) % selectable.value;
}

function executeActive() {
  if (mode.value === 'help') return;
  selectableAt(activeIndex.value)?.();
  visible.value = false;
}

function run(runFn: () => void) {
  visible.value = false;
  runFn();
}

watch(visible, (v) => {
  if (v) open(mode.value);
  // 关闭时主动释放焦点：v-show 只是隐藏，焦点留在输入框会让所有单键快捷键被「输入中」规则拦掉
  else inputEl.value?.blur();
});

defineExpose({ open });
</script>

<template>
  <div
    v-show="visible"
    class="fixed inset-0 z-[10000] flex items-start justify-center pt-[15vh] px-4 bg-[rgba(3,4,8,0.7)] backdrop-blur-sm transition-opacity"
    @click="visible = false"
  >
    <div
      class="w-full max-w-[600px] bg-[rgba(12,14,23,0.95)] border border-cyber-cyan/40 rounded-md shadow-[0_0_50px_rgba(0,240,255,0.15),0_20px_60px_rgba(0,0,0,0.8)] overflow-hidden font-mono flex flex-col"
      @click.stop
    >
      <div class="flex items-center px-4 py-3 border-b border-cyber-line shrink-0">
        <Search v-if="mode === 'cmd'" class="w-5 h-5 text-cyber-cyan mr-3 shrink-0" />
        <CircleHelp v-else class="w-5 h-5 text-cyber-cyan mr-3 shrink-0" />

        <input
          ref="inputEl"
          v-model="query"
          type="text"
          :placeholder="mode === 'help' ? '快捷键列表' : '输入搜索词或命令（输入 ? 查看快捷键）...'"
          :readonly="mode === 'help'"
          autocomplete="off"
          spellcheck="false"
          class="flex-1 bg-transparent border-none outline-none text-white text-[15px] tracking-wide placeholder:text-cyber-dim2 cursor-default focus:outline-none"
          @keydown.escape.prevent="visible = false"
          @keydown.down.prevent="navigate(1)"
          @keydown.up.prevent="navigate(-1)"
          @keydown.enter.prevent="executeActive"
          @input="onInput"
        />
        <button
          class="text-[10px] text-cyber-dim border border-cyber-line2 rounded-sm px-1.5 py-0.5 shrink-0 hover:text-cyber-magenta transition-colors"
          @click="visible = false"
        >
          Esc
        </button>
      </div>

      <div class="max-h-[60vh] overflow-y-auto p-2">
        <div v-if="mode === 'cmd'">
          <div v-show="filteredCommands.length > 0" class="mb-2">
            <div class="text-[10px] text-cyber-dim tracking-widest px-2 py-1 uppercase">动作</div>
            <div
              v-for="cmd in filteredCommands"
              :key="cmd.id"
              :class="[
                cmd.available
                  ? activeIndex === usableCommands.indexOf(cmd)
                    ? 'bg-cyber-cyan/10 border-cyber-cyan/30 text-cyber-cyan'
                    : 'border-transparent text-cyber-text hover:bg-white/5'
                  : 'border-transparent text-cyber-dim2 cursor-not-allowed',
              ]"
              class="flex items-center gap-3 px-3 py-2.5 rounded-sm border cursor-pointer transition-colors"
              @click="cmd.available && run(cmd.run)"
              @mouseenter="cmd.available && (activeIndex = usableCommands.indexOf(cmd))"
            >
              <div
                class="w-6 h-6 flex items-center justify-center rounded-sm bg-cyber-line/50 text-[10px] font-bold"
              >
                {{ cmd.icon }}
              </div>
              <span class="text-[13px]">{{ cmd.label }}</span>
              <span v-if="cmd.hint && !cmd.available" class="text-[10px] text-cyber-dim2">
                {{ cmd.hint }}
              </span>
              <span
                v-if="cmd.shortcut"
                class="ml-auto text-[10px] text-cyber-dim2 border border-cyber-line px-1 rounded-sm"
                >{{ cmd.shortcut }}</span
              >
            </div>
          </div>

          <div v-show="query.trim().length > 0 && matchedExtra.length > 0" class="mb-2">
            <div class="text-[10px] text-cyber-dim tracking-widest px-2 py-1 uppercase">搜索</div>
            <div
              v-for="(item, idx) in matchedExtra"
              :key="item.id"
              :class="
                activeIndex === usableCommands.length + idx
                  ? 'bg-cyber-cyan/10 border-cyber-cyan/30 text-cyber-cyan'
                  : 'border-transparent text-cyber-text hover:bg-white/5'
              "
              class="flex items-center justify-between px-3 py-2 rounded-sm border cursor-pointer transition-colors"
              @click="run(item.run)"
              @mouseenter="activeIndex = usableCommands.length + idx"
            >
              <span class="text-[13px]">{{ item.label }}</span>
              <span class="text-[10px] text-cyber-dim">{{ item.hint }}</span>
            </div>
          </div>

          <div
            v-show="filteredCommands.length === 0 && matchedExtra.length === 0"
            class="py-10 text-center text-cyber-dim text-[12px]"
          >
            没有找到相关命令
          </div>
        </div>

        <div v-else class="flex flex-col gap-3 p-3">
          <div v-for="group in helpGroups" :key="group.title">
            <div class="text-[10px] text-cyber-dim tracking-widest uppercase mb-1">
              {{ group.title }}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
              <div
                v-for="row in group.rows"
                :key="row.id"
                class="flex items-center justify-between py-1 border-b border-white/5"
              >
                <span class="text-cyber-text text-[12px]">{{ row.label }}</span>
                <kbd
                  class="text-cyber-dim2 bg-cyber-panel2 border border-cyber-line2 rounded-sm px-1.5 py-0.5 text-[10px]"
                  >{{ row.shortcut }}</kbd
                >
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        class="px-4 py-2 border-t border-cyber-line bg-black/20 text-[10px] text-cyber-dim2 flex justify-between items-center shrink-0"
      >
        <span>{{ mode === 'help' ? '按 Esc 返回' : '按 ↑↓ 选择，Enter 确认' }}</span>
        <span v-show="mode === 'cmd'">按 <kbd class="text-cyber-dim">?</kbd> 查看快捷键</span>
      </div>
    </div>
  </div>
</template>
