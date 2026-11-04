<script setup lang="ts">
import type { AssetVersion } from '../types';
import { unknownHint, type VersionStatus } from '../editor/verify';

defineProps<{
  versions: AssetVersion[];
  activeTag: string;
  statuses: Record<string, VersionStatus>;
}>();
defineEmits<{ select: [tag: string]; recheck: [tag: string] }>();

const STATUS_LABEL: Record<VersionStatus, string> = {
  valid: '文件有效',
  missing: '文件已移动或删除',
  unknown: '未校验',
};

/** 状态点是唯一能挂长文案的位置；unknown 要说明具体原因 */
function dotTitle(v: AssetVersion, status: VersionStatus): string {
  return status === 'unknown' ? unknownHint(v) : STATUS_LABEL[status];
}

const STATUS_DOT: Record<VersionStatus, string> = {
  valid: 'bg-cyber-lime shadow-[0_0_8px_#c6ff00]',
  missing: 'bg-cyber-magenta shadow-[0_0_8px_#ff2e88]',
  unknown: 'bg-cyber-dim2',
};
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex items-center font-mono text-[10.5px] uppercase tracking-widest text-cyber-dim">
      <span class="text-cyber-text font-semibold tracking-normal">版本链</span>
      <div class="flex-1 h-px ml-2.5 bg-gradient-to-r from-cyber-line2 to-transparent"></div>
      <span class="text-[10px] text-cyber-dim2">{{ versions.length }}</span>
    </div>

    <ul class="flex flex-col gap-1" role="listbox" aria-label="版本链">
      <li v-for="v in versions" :key="v.tag" class="flex items-stretch gap-1">
        <button
          :aria-selected="v.tag === activeTag"
          role="option"
          :class="
            v.tag === activeTag
              ? 'border-cyber-cyan/60 bg-cyber-cyan/5 text-cyber-text'
              : 'border-cyber-line text-cyber-dim hover:border-cyber-line2 hover:bg-white/5 hover:text-cyber-text'
          "
          class="flex-1 min-w-0 text-left border rounded-sm px-2.5 py-2 transition-all flex flex-col gap-1"
          @click="$emit('select', v.tag)"
        >
          <span class="flex items-center gap-2 font-mono text-[11px]">
            <span
              :class="STATUS_DOT[statuses[v.tag] ?? 'unknown']"
              class="w-1.5 h-1.5 rounded-full shrink-0"
              :title="dotTitle(v, statuses[v.tag] ?? 'unknown')"
            ></span>
            <b :class="v.tag === activeTag ? 'text-cyber-cyan' : ''" class="font-semibold">{{
              v.tag
            }}</b>
            <span class="text-[9.5px] text-cyber-dim2">{{ v.date }}</span>
            <span class="ml-auto text-[9px] text-cyber-dim2">{{ v.format }}</span>
          </span>
          <span class="font-display text-[11px] leading-snug text-cyber-dim line-clamp-1">{{
            v.note
          }}</span>
        </button>
        <button
          v-if="(statuses[v.tag] ?? 'unknown') !== 'valid'"
          class="shrink-0 px-2 border border-cyber-line rounded-sm font-mono text-[9.5px] text-cyber-dim2 hover:text-cyber-cyan hover:border-cyber-cyan/50 transition-colors"
          title="重新选择文件以校验"
          @click="$emit('recheck', v.tag)"
        >
          校验
        </button>
      </li>
    </ul>
  </div>
</template>
