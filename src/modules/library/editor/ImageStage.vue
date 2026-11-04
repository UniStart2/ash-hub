<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { paintOriented } from './exportImage';
import {
  clampCrop,
  ratioOf,
  type AspectKey,
  type CropRect,
  type Rotation,
  type Size,
} from './geometry';

const props = defineProps<{
  bitmap: ImageBitmap;
  rotation: Rotation;
  flipH: boolean;
  flipV: boolean;
  crop: CropRect;
  aspect: AspectKey;
  filterCss: string;
}>();

const emit = defineEmits<{ 'update:crop': [CropRect] }>();

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se';

const canvas = ref<HTMLCanvasElement | null>(null);
const oriented = ref<Size>({ w: 0, h: 0 });
const drag = ref<{ mode: DragMode; startX: number; startY: number; crop: CropRect } | null>(null);

/** 朝向层重绘：旋转/翻转/换源时才发生，滤镜交给 CSS，拖动裁切框不重绘 */
function paint() {
  const el = canvas.value;
  if (!el) return;
  oriented.value = paintOriented(el, props.bitmap, props.rotation, props.flipH, props.flipV);
}

onMounted(async () => {
  await nextTick();
  paint();
});

watch(
  () => [props.bitmap, props.rotation, props.flipH, props.flipV] as const,
  () => paint(),
);

const boxStyle = computed(() => {
  const size = oriented.value;
  const c = props.crop;
  if (!size.w || !size.h) return {};
  return {
    left: `${(c.x / size.w) * 100}%`,
    top: `${(c.y / size.h) * 100}%`,
    width: `${(c.w / size.w) * 100}%`,
    height: `${(c.h / size.h) * 100}%`,
  };
});

/** 框外四边的百分比，用于压暗遮罩 */
const dims = computed(() => {
  const size = oriented.value;
  const c = props.crop;
  if (!size.w || !size.h) return { t: 0, b: 0, l: 0, r: 0 };
  return {
    t: (c.y / size.h) * 100,
    b: ((size.h - c.y - c.h) / size.h) * 100,
    l: (c.x / size.w) * 100,
    r: ((size.w - c.x - c.w) / size.w) * 100,
  };
});

/** 屏幕像素 → 图像像素的换算：canvas 被 CSS 缩放，必须按实际渲染宽度折算 */
function pxPerScreen(): number {
  const el = canvas.value;
  if (!el || !oriented.value.w) return 1;
  const rect = el.getBoundingClientRect();
  return rect.width ? oriented.value.w / rect.width : 1;
}

function beginDrag(e: PointerEvent, mode: DragMode) {
  if (!canvas.value) return;
  e.preventDefault();
  drag.value = { mode, startX: e.clientX, startY: e.clientY, crop: { ...props.crop } };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', endDrag, { once: true });
}

function onMove(e: PointerEvent) {
  const state = drag.value;
  if (!state) return;
  const k = pxPerScreen();
  const dx = (e.clientX - state.startX) * k;
  const dy = (e.clientY - state.startY) * k;
  const c = state.crop;
  let next: CropRect;
  switch (state.mode) {
    case 'move':
      next = { x: c.x + dx, y: c.y + dy, w: c.w, h: c.h };
      break;
    case 'se':
      next = { x: c.x, y: c.y, w: c.w + dx, h: c.h + dy };
      break;
    case 'sw':
      next = { x: c.x + dx, y: c.y, w: c.w - dx, h: c.h + dy };
      break;
    case 'ne':
      next = { x: c.x, y: c.y + dy, w: c.w + dx, h: c.h - dy };
      break;
    default:
      next = { x: c.x + dx, y: c.y + dy, w: c.w - dx, h: c.h - dy };
      break;
  }
  emit('update:crop', clampCrop(next, oriented.value));
}

function endDrag() {
  drag.value = null;
  window.removeEventListener('pointermove', onMove);
}

onBeforeUnmount(() => window.removeEventListener('pointermove', onMove));

const locked = computed(() => ratioOf(props.aspect) !== null);

const CORNERS: { mode: DragMode; cls: string }[] = [
  { mode: 'nw', cls: '-left-1.5 -top-1.5 cursor-nwse-resize' },
  { mode: 'ne', cls: '-right-1.5 -top-1.5 cursor-nesw-resize' },
  { mode: 'sw', cls: '-left-1.5 -bottom-1.5 cursor-nesw-resize' },
  { mode: 'se', cls: '-right-1.5 -bottom-1.5 cursor-nwse-resize' },
];
</script>

<template>
  <div class="relative inline-block select-none">
    <canvas
      ref="canvas"
      class="block max-w-full max-h-[60vh] w-auto h-auto"
      :style="{ filter: filterCss }"
    ></canvas>

    <!-- 压暗框外区域：四块矩形而非超大 box-shadow——阴影需要 overflow-hidden 裁剪，
         而那会把边角的缩放手柄一起裁掉，抓不住 -->
    <div class="absolute inset-0 pointer-events-none">
      <div
        class="absolute left-0 right-0 top-0 bg-black/55"
        :style="{ height: `${dims.t}%` }"
      ></div>
      <div
        class="absolute left-0 right-0 bottom-0 bg-black/55"
        :style="{ height: `${dims.b}%` }"
      ></div>
      <div
        class="absolute left-0 bg-black/55"
        :style="{ width: `${dims.l}%`, top: `${dims.t}%`, bottom: `${dims.b}%` }"
      ></div>
      <div
        class="absolute right-0 bg-black/55"
        :style="{ width: `${dims.r}%`, top: `${dims.t}%`, bottom: `${dims.b}%` }"
      ></div>
    </div>

    <div
      class="absolute border-2 border-cyber-cyan cursor-move"
      :style="boxStyle"
      @pointerdown="beginDrag($event, 'move')"
    >
      <template v-if="!locked">
        <span
          v-for="corner in CORNERS"
          :key="corner.mode"
          class="absolute w-3 h-3 bg-cyber-cyan"
          :class="corner.cls"
          @pointerdown.stop="beginDrag($event, corner.mode)"
        />
      </template>
      <!-- 锁定比例时只留右下角：其余角会以对角为锚变形，语义不清 -->
      <span
        v-else
        class="absolute -right-1.5 -bottom-1.5 w-3 h-3 bg-cyber-cyan cursor-nwse-resize"
        @pointerdown.stop="beginDrag($event, 'se')"
      />
    </div>
  </div>
</template>
