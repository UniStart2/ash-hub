<script setup lang="ts">
// 带标签的数值滑条：编辑器的数值型参数统一用它，避免每个面板各写一遍 label+range+读数
defineProps<{
  label: string;
  modelValue: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [number] }>();
</script>

<template>
  <label class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim">
    <span class="w-12 shrink-0">{{ label }}</span>
    <input
      type="range"
      class="flex-1 accent-cyber-cyan"
      :min="min"
      :max="max"
      :step="step"
      :value="modelValue"
      @input="emit('update:modelValue', Number(($event.target as HTMLInputElement).value))"
    />
    <span class="w-14 text-right text-cyber-text">{{ modelValue }}{{ unit ?? '' }}</span>
  </label>
</template>
