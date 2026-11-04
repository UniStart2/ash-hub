<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';

const props = defineProps<{
  peaks: number[];
  duration: number;
  start: number;
  end: number;
  loopStart?: number | null;
  loopEnd?: number | null;
}>();

const emit = defineEmits<{ 'update:start': [number]; 'update:end': [number] }>();

const canvas = ref<HTMLCanvasElement | null>(null);
const HEIGHT = 96;

const percent = (seconds: number) =>
  `${Math.min(100, Math.max(0, props.duration ? (seconds / props.duration) * 100 : 0))}%`;

const selection = computed(() => ({
  left: percent(props.start),
  width: percent(Math.max(0, props.end - props.start)),
}));

const loopBox = computed(() => {
  if (props.loopStart == null || props.loopEnd == null) return null;
  return {
    left: percent(props.loopStart),
    width: percent(Math.max(0, props.loopEnd - props.loopStart)),
  };
});

/** 峰值画进 canvas：设备像素比放大，避免细柱在高分屏上糊成一片 */
function paint() {
  const el = canvas.value;
  if (!el) return;
  const ratio = window.devicePixelRatio || 1;
  const width = el.clientWidth || 600;
  if (el.width !== Math.round(width * ratio)) el.width = Math.round(width * ratio);
  if (el.height !== Math.round(HEIGHT * ratio)) el.height = Math.round(HEIGHT * ratio);
  const ctx = el.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, el.width, el.height);
  const peaks = props.peaks;
  if (peaks.length === 0) return;

  const barWidth = el.width / peaks.length;
  ctx.fillStyle = 'rgba(0,240,255,0.55)';
  peaks.forEach((peak, index) => {
    const h = Math.max(1, peak * el.height);
    ctx.fillRect(index * barWidth, (el.height - h) / 2, Math.max(1, barWidth - 0.5), h);
  });
}

watch(
  () => [props.peaks, canvas.value],
  () => paint(),
  { flush: 'post' },
);

type DragTarget = 'start' | 'end';
const drag = ref<DragTarget | null>(null);

function secondsAt(clientX: number): number {
  const el = canvas.value;
  if (!el || !props.duration) return 0;
  const rect = el.getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  return Number((ratio * props.duration).toFixed(3));
}

function beginDrag(e: PointerEvent, target: DragTarget) {
  e.preventDefault();
  drag.value = target;
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', endDrag, { once: true });
}

function onMove(e: PointerEvent) {
  if (!drag.value) return;
  const seconds = secondsAt(e.clientX);
  if (drag.value === 'start') emit('update:start', Math.min(seconds, props.end - 0.05));
  else emit('update:end', Math.max(seconds, props.start + 0.05));
}

function endDrag() {
  drag.value = null;
  window.removeEventListener('pointermove', onMove);
}

onBeforeUnmount(() => window.removeEventListener('pointermove', onMove));
</script>

<template>
  <div class="relative select-none">
    <canvas
      ref="canvas"
      class="block w-full rounded-sm bg-black/40"
      :style="{ height: `${HEIGHT}px` }"
    ></canvas>

    <div
      v-if="loopBox"
      class="absolute inset-y-0 pointer-events-none border border-cyber-magenta/60 bg-cyber-magenta/10"
      :style="loopBox"
    ></div>

    <div
      class="absolute inset-y-0 pointer-events-none bg-cyber-cyan/10 border-y-2 border-cyber-cyan"
      :style="selection"
    ></div>

    <button
      class="absolute inset-y-0 w-2 -ml-1 cursor-ew-resize bg-cyber-cyan/80 hover:bg-cyber-cyan focus:outline-none"
      :style="{ left: selection.left }"
      title="裁剪起点"
      aria-label="裁剪起点"
      @pointerdown="beginDrag($event, 'start')"
    ></button>
    <button
      class="absolute inset-y-0 w-2 -ml-1 cursor-ew-resize bg-cyber-cyan/80 hover:bg-cyber-cyan focus:outline-none"
      :style="{ left: `calc(${selection.left} + ${selection.width})` }"
      title="裁剪终点"
      aria-label="裁剪终点"
      @pointerdown="beginDrag($event, 'end')"
    ></button>
  </div>
</template>
