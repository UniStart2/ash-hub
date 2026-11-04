<script setup lang="ts">
import { RotateCcw, RotateCw } from 'lucide-vue-next';
import { ASPECT_PRESETS, OUTPUT_FORMATS, type FilterState } from './geometry';
import type { useImageEditor } from './useImageEditor';

// 直接吃编辑态对象：它是一组 ref 的普通对象，不是全局状态，
// 传 props 逐个接线反而把 8 个字段的契约抄两遍
const props = defineProps<{ editor: ReturnType<typeof useImageEditor> }>();

const {
  aspect,
  crop,
  flipH,
  flipV,
  scaleFactor,
  scaleMode,
  filter,
  format,
  quality,
  isLossy,
  rotateBy,
  setAspect,
  setScaleFactor,
  setScaleMode,
  setFormat,
  setQuality,
  toggleFlipH,
  toggleFlipV,
  resetFilter,
  setFilter,
} = props.editor;

const SCALE_OPTIONS = [
  { label: '0.5×', factor: 0.5 },
  { label: '1×', factor: 1 },
  { label: '2×', factor: 2 },
  { label: '4×', factor: 4 },
];

const FILTERS: { key: keyof FilterState; label: string }[] = [
  { key: 'brightness', label: '亮度' },
  { key: 'contrast', label: '对比' },
  { key: 'saturate', label: '饱和' },
];
</script>

<template>
  <section class="flex flex-col gap-2">
    <div class="section-title"><span>裁切比例</span><i></i></div>
    <div class="flex flex-wrap gap-1.5">
      <button
        v-for="preset in ASPECT_PRESETS"
        :key="preset.key"
        class="chip"
        :class="aspect === preset.key ? 'chip-on' : 'chip-off'"
        @click="setAspect(preset.key)"
      >
        {{ preset.label }}
      </button>
    </div>
    <p class="font-mono text-[10px] text-cyber-dim2">{{ crop.w }} × {{ crop.h }} px</p>
  </section>

  <section class="flex flex-col gap-2">
    <div class="section-title"><span>变换</span><i></i></div>
    <div class="flex flex-wrap gap-1.5">
      <button class="chip chip-off flex items-center gap-1" @click="rotateBy(-90)">
        <RotateCcw class="w-3 h-3" />逆 90°
      </button>
      <button class="chip chip-off flex items-center gap-1" @click="rotateBy(90)">
        <RotateCw class="w-3 h-3" />顺 90°
      </button>
      <button class="chip" :class="flipH ? 'chip-on' : 'chip-off'" @click="toggleFlipH">
        水平翻转
      </button>
      <button class="chip" :class="flipV ? 'chip-on' : 'chip-off'" @click="toggleFlipV">
        垂直翻转
      </button>
    </div>
  </section>

  <section class="flex flex-col gap-2">
    <div class="section-title"><span>缩放</span><i></i></div>
    <div class="flex flex-wrap gap-1.5">
      <button
        v-for="option in SCALE_OPTIONS"
        :key="option.label"
        class="chip"
        :class="scaleFactor === option.factor ? 'chip-on' : 'chip-off'"
        @click="setScaleFactor(option.factor)"
      >
        {{ option.label }}
      </button>
    </div>
    <div class="flex gap-1.5">
      <button
        class="chip"
        :class="scaleMode === 'nearest' ? 'chip-on' : 'chip-off'"
        @click="setScaleMode('nearest')"
      >
        最近邻
      </button>
      <button
        class="chip"
        :class="scaleMode === 'bilinear' ? 'chip-on' : 'chip-off'"
        @click="setScaleMode('bilinear')"
      >
        双线性
      </button>
    </div>
  </section>

  <section class="flex flex-col gap-2">
    <div class="section-title">
      <span>滤镜</span><i></i>
      <button
        class="ml-auto font-mono text-[10px] text-cyber-dim2 hover:text-cyber-cyan"
        @click="resetFilter"
      >
        重置
      </button>
    </div>
    <label
      v-for="item in FILTERS"
      :key="item.key"
      class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim"
    >
      <span class="w-8 shrink-0">{{ item.label }}</span>
      <input
        type="range"
        min="0"
        max="200"
        step="1"
        class="flex-1 accent-cyber-cyan"
        :value="filter[item.key]"
        @input="setFilter(item.key, Number(($event.target as HTMLInputElement).value))"
      />
      <span class="w-9 text-right text-cyber-text">{{ filter[item.key] }}</span>
    </label>
  </section>

  <section class="flex flex-col gap-2">
    <div class="section-title"><span>输出</span><i></i></div>
    <div class="flex flex-wrap gap-1.5">
      <button
        v-for="item in OUTPUT_FORMATS"
        :key="item.key"
        class="chip"
        :class="format === item.key ? 'chip-on' : 'chip-off'"
        @click="setFormat(item.key)"
      >
        {{ item.label }}
      </button>
    </div>
    <label v-if="isLossy" class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim">
      <span class="w-8 shrink-0">质量</span>
      <input
        type="range"
        min="0.4"
        max="1"
        step="0.02"
        class="flex-1 accent-cyber-cyan"
        :value="quality"
        @input="setQuality(Number(($event.target as HTMLInputElement).value))"
      />
      <span class="w-9 text-right text-cyber-text">{{ Math.round(quality * 100) }}</span>
    </label>
  </section>
</template>

<style scoped>
.section-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: var(--color-cyber-dim);
}

.section-title span {
  color: var(--color-cyber-text);
  font-weight: 600;
  letter-spacing: normal;
  text-transform: none;
}

.section-title i {
  flex: 1;
  height: 1px;
  background: linear-gradient(to right, var(--color-cyber-line2), transparent);
}

.chip {
  padding: 3px 8px;
  font-family: var(--font-mono);
  font-size: 11px;
  border: 1px solid transparent;
  border-radius: 2px;
  transition: all 0.15s;
}

.chip-on {
  color: #02181a;
  font-weight: 700;
  background: var(--color-cyber-cyan);
  border-color: var(--color-cyber-cyan);
}

.chip-off {
  color: var(--color-cyber-dim);
  border-color: var(--color-cyber-line);
}

.chip-off:hover {
  color: var(--color-cyber-text);
  background: rgb(255 255 255 / 5%);
  border-color: var(--color-cyber-line2);
}
</style>
