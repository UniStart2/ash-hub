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
        :class="aspect === preset.key ? 'chip-on' : ''"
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
      <button class="chip" :class="flipH ? 'chip-on' : ''" @click="toggleFlipH">水平翻转</button>
      <button class="chip" :class="flipV ? 'chip-on' : ''" @click="toggleFlipV">垂直翻转</button>
    </div>
  </section>

  <section class="flex flex-col gap-2">
    <div class="section-title"><span>缩放</span><i></i></div>
    <div class="flex flex-wrap gap-1.5">
      <button
        v-for="option in SCALE_OPTIONS"
        :key="option.label"
        class="chip"
        :class="scaleFactor === option.factor ? 'chip-on' : ''"
        @click="setScaleFactor(option.factor)"
      >
        {{ option.label }}
      </button>
    </div>
    <div class="flex gap-1.5">
      <button
        class="chip"
        :class="scaleMode === 'nearest' ? 'chip-on' : ''"
        @click="setScaleMode('nearest')"
      >
        最近邻
      </button>
      <button
        class="chip"
        :class="scaleMode === 'bilinear' ? 'chip-on' : ''"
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
        :class="format === item.key ? 'chip-on' : ''"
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
