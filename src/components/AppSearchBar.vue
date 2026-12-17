<script setup lang="ts">
// 两域共用搜索条：只承载「输入 + 清空 + 命令面板入口」，检索语义由模块自己决定。
// Esc 不在组件内处理——统一由 useHotkeyDispatcher 的级联负责，避免两套按键系统。

import { ref } from 'vue';
import { Search } from 'lucide-vue-next';
import { openPalette } from '../composables/commands';

const model = defineModel<string>({ required: true });

defineProps<{
  placeholder: string;
  /** 输入框 id：模块内的 <label for> 或测试定位用 */
  inputId?: string;
}>();

const inputEl = ref<HTMLInputElement | null>(null);

function focus() {
  inputEl.value?.focus();
}

defineExpose({ focus });
</script>

<template>
  <div
    class="relative flex items-center gap-3 h-12.5 px-4 bg-linear-to-b from-cyber-panel2 to-cyber-panel border border-cyber-line rounded-sm transition-all group focus-within:border-cyber-cyan/50 focus-within:shadow-[0_0_30px_rgba(0,240,255,0.07)] cursor-text"
    @click="focus()"
  >
    <div
      class="absolute left-0 top-0 w-0.75 h-full bg-cyber-cyan shadow-[0_0_12px_#00f0ff] opacity-0 transition-opacity rounded-l-sm group-focus-within:opacity-100"
    ></div>
    <Search
      class="w-3.75 h-3.75 text-cyber-dim group-focus-within:text-cyber-cyan transition-colors shrink-0"
    />
    <input
      :id="inputId"
      ref="inputEl"
      v-model="model"
      type="text"
      :placeholder="placeholder"
      class="flex-1 min-w-0 bg-transparent border-none outline-none text-white font-mono text-[13.5px] tracking-wide placeholder:text-cyber-dim2"
      autocomplete="off"
      spellcheck="false"
    />
    <button
      v-show="model.length > 0"
      class="text-cyber-dim hover:text-cyber-magenta p-1 shrink-0"
      title="清空搜索"
      @click.stop="model = ''"
    >
      <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M18 6L6 18M6 6l12 12" />
      </svg>
    </button>
    <button
      class="ml-1 flex items-center gap-1.5 px-2 py-1 bg-black/25 border border-cyber-line2 rounded-sm text-cyber-dim hover:text-cyber-cyan hover:border-cyber-cyan/40 transition-colors shrink-0 group-focus-within:border-cyber-cyan/40"
      title="打开命令面板"
      @click.stop="openPalette('cmd')"
    >
      <svg
        class="w-3.5 h-3.5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path
          d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z"
        />
      </svg>
      <span class="font-mono text-[10px] tracking-wider hidden sm:inline-block">Ctrl K</span>
    </button>
    <kbd
      class="font-mono text-[10px] text-cyber-dim2 border border-cyber-line2 rounded-sm px-1.5 py-0.5 shrink-0 group-focus-within:hidden sm:hidden"
      >/</kbd
    >
  </div>
</template>
