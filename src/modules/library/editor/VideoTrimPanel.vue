<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { VIDEO_FORMATS, clampTrim, coverArgs, videoArgs, videoFormatOf } from './video';
import { fileBytes, transcode } from './ffmpeg';
import type { MediaPayload } from './mediaPayload';
import NumberField from './NumberField.vue';
import { toast } from '../../../composables/useToast';

const props = defineProps<{ file: Blob; filename: string }>();
const emit = defineEmits<{ export: [payload: MediaPayload] }>();

const video = ref<HTMLVideoElement | null>(null);
const url = ref('');
const duration = ref(0);
const start = ref(0);
const end = ref(0);
const formatKey = ref<(typeof VIDEO_FORMATS)[number]['key']>('mp4');
const working = ref(false);
const progress = ref(0);

const format = computed(() => videoFormatOf(formatKey.value));

function bindSource() {
  if (url.value) URL.revokeObjectURL(url.value);
  duration.value = 0;
  start.value = 0;
  end.value = 0;
  url.value = URL.createObjectURL(props.file);
}

onMounted(bindSource);
watch(() => props.file, bindSource);

onUnmounted(() => {
  if (url.value) URL.revokeObjectURL(url.value);
});

/**
 * MediaRecorder 产出的 webm 常缺 duration（读到 Infinity）：跳到极大时间点逼浏览器
 * 走完索引解析，之后 durationchange 会带回真实时长，再把播放头拉回起点。
 */
function onMeta() {
  const el = video.value;
  if (!el) return;
  if (!Number.isFinite(el.duration)) {
    el.currentTime = 1e101;
    return;
  }
  syncDuration();
}

function syncDuration() {
  const el = video.value;
  if (!el || !Number.isFinite(el.duration)) return;
  duration.value = Number(el.duration.toFixed(2));
  start.value = 0;
  end.value = duration.value;
  el.currentTime = 0;
}

function seek(time: number) {
  const el = video.value;
  if (el && Number.isFinite(time)) el.currentTime = Math.min(time, duration.value || time);
}

function onStart(value: number) {
  start.value = clampTrim(value, end.value, duration.value).start;
  seek(start.value);
}

function onEnd(value: number) {
  end.value = clampTrim(start.value, value, duration.value).end;
}

function inputNameFor(filename: string, mime: string): string {
  if (/\.[a-z0-9]{2,5}$/i.test(filename)) return filename;
  const ext = mime.split('/')[1]?.split('+')[0] ?? 'bin';
  return `${filename}.${ext}`;
}

async function runExport() {
  if (working.value) return;
  working.value = true;
  progress.value = 0;
  try {
    const inputName = inputNameFor(props.filename, props.file.type);
    const outputName = `out.${format.value.ext}`;
    const blob = await transcode({
      inputName,
      data: await fileBytes(props.file),
      outputName,
      args: videoArgs({
        inputName,
        outputName,
        start: start.value,
        end: end.value,
        format: format.value,
      }),
      onProgress: (ratio) => (progress.value = ratio),
    });
    emit('export', {
      blob,
      ext: format.value.ext,
      format: format.value.label.toUpperCase(),
      note: `视频 ${format.value.label} · ${start.value}–${end.value}s`,
      meta: { duration: `${(end.value - start.value).toFixed(2)} s` },
    });
  } catch (err) {
    toast((err as Error).message.split('\n')[0] || '转码失败', 'warn');
  } finally {
    working.value = false;
  }
}

async function exportCover() {
  if (working.value) return;
  working.value = true;
  progress.value = 0;
  try {
    const inputName = inputNameFor(props.filename, props.file.type);
    const blob = await transcode({
      inputName,
      data: await fileBytes(props.file),
      outputName: 'cover.png',
      args: coverArgs({ inputName, outputName: 'cover.png', time: start.value }),
    });
    emit('export', {
      blob,
      ext: 'png',
      format: 'PNG',
      note: `封面帧 ${start.value.toFixed(2)}s`,
      meta: { source: '视频封面帧' },
    });
  } catch (err) {
    toast((err as Error).message.split('\n')[0] || '封面帧导出失败', 'warn');
  } finally {
    working.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <video
      ref="video"
      :src="url || undefined"
      class="max-h-[46vh] w-full rounded-sm bg-black"
      controls
      playsinline
      @loadedmetadata="onMeta"
      @durationchange="onMeta"
    ></video>

    <section class="flex flex-col gap-2">
      <div class="section-title"><span>裁剪区间</span><i></i></div>
      <NumberField
        label="起点"
        :model-value="start"
        :min="0"
        :max="duration || 1"
        :step="0.01"
        unit="s"
        @update:model-value="onStart"
      />
      <NumberField
        label="终点"
        :model-value="end"
        :min="0"
        :max="duration || 1"
        :step="0.01"
        unit="s"
        @update:model-value="onEnd"
      />
      <p class="font-mono text-[10px] text-cyber-dim2">
        区间 {{ (end - start).toFixed(2) }}s / 原始 {{ duration.toFixed(2) }}s
      </p>
    </section>

    <section class="flex flex-col gap-2">
      <div class="section-title"><span>输出格式</span><i></i></div>
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="item in VIDEO_FORMATS"
          :key="item.key"
          class="chip"
          :class="formatKey === item.key ? 'chip-on' : ''"
          @click="formatKey = item.key"
        >
          {{ item.label }}
        </button>
      </div>
      <p v-if="formatKey === 'webm'" class="font-mono text-[10px] text-cyber-dim2">
        VP9 在 wasm 单线程下明显慢于 x264，长片请先裁剪
      </p>
    </section>

    <div class="mt-auto flex flex-col gap-2">
      <button
        class="w-full px-3 py-2 border rounded-sm font-mono text-[11.5px] transition-all"
        :class="
          working
            ? 'border-cyber-line text-cyber-dim2 cursor-wait'
            : 'border-cyber-cyan/50 text-cyber-cyan hover:bg-cyber-cyan/10'
        "
        :disabled="working || duration === 0"
        @click="runExport"
      >
        {{ working ? `转码中 ${Math.round(progress * 100)}%` : `导出 ${format.label}` }}
      </button>
      <button
        class="w-full px-3 py-1.5 border border-cyber-line rounded-sm font-mono text-[10.5px] text-cyber-dim hover:text-cyber-cyan hover:border-cyber-cyan/40 transition-colors"
        :disabled="working || duration === 0"
        @click="exportCover"
      >
        导出封面帧（当前起点）
      </button>
    </div>
  </div>
</template>
