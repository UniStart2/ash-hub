<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import {
  AUDIO_FORMATS,
  audioArgs,
  audioFormatOf,
  buildLoopSidecar,
  clampFades,
  clampRange,
  computePeaks,
} from './audio';
import { fileBytes, transcode } from './ffmpeg';
import { jsonBytes, zipFiles } from './package';
import NumberField from './NumberField.vue';
import type { MediaPayload } from './mediaPayload';
import WaveformStrip from './WaveformStrip.vue';
import { toast } from '../../../composables/useToast';

const props = defineProps<{ file: Blob; filename: string }>();
const emit = defineEmits<{ export: [payload: MediaPayload] }>();

const duration = ref(0);
const peaks = ref<number[]>([]);
const start = ref(0);
const end = ref(0);
const gain = ref(1);
const fadeIn = ref(0);
const fadeOut = ref(0);
const loopOn = ref(false);
const loopStart = ref(0);
const loopEnd = ref(0);
const formatKey = ref<(typeof AUDIO_FORMATS)[number]['key']>('wav');
const working = ref(false);
const decodeError = ref('');
const progress = ref(0);

const format = computed(() => audioFormatOf(formatKey.value));
const span = computed(() => Number((end.value - start.value).toFixed(3)));

async function load() {
  decodeError.value = '';
  duration.value = 0;
  peaks.value = [];
  try {
    const buffer = await props.file.arrayBuffer();
    const ctx = new AudioContext();
    const audio = await ctx.decodeAudioData(buffer);
    duration.value = audio.duration;
    start.value = 0;
    end.value = Number(audio.duration.toFixed(3));
    loopStart.value = 0;
    loopEnd.value = end.value;
    // 多声道混到单声道再取峰值：波形只要形状，不需要分轨
    const mixed = new Float32Array(audio.length);
    for (let ch = 0; ch < audio.numberOfChannels; ch += 1) {
      const data = audio.getChannelData(ch);
      for (let i = 0; i < data.length; i += 1) mixed[i] += data[i] / audio.numberOfChannels;
    }
    peaks.value = computePeaks(mixed, 480);
    await ctx.close();
  } catch (err) {
    // 浏览器解码能力受限（例如 Chromium 无 MP3/AAC 编解码器）时必须说清楚，
    // 否则用户只看到 0.00s 与一个永远点不动的导出按钮
    decodeError.value = `无法解码该音频：${(err as Error).message || '格式不受浏览器支持'}`;
    toast('无法解码该音频，请换 WAV / OGG 等浏览器可解码的格式', 'warn');
  }
}

onMounted(() => void load());

// 替换源文件后必须重新解码：只跟 props 变、组件不重挂，onMounted 不会再跑
watch(
  () => props.file,
  () => void load(),
);

function onStart(value: number) {
  start.value = clampRange(value, end.value, duration.value).start;
}

function onEnd(value: number) {
  end.value = clampRange(start.value, value, duration.value).end;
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
    const trim = {
      start: start.value,
      end: end.value,
      gain: gain.value,
      ...clampFades({
        start: start.value,
        end: end.value,
        gain: gain.value,
        fadeIn: fadeIn.value,
        fadeOut: fadeOut.value,
      }),
    };
    const target = format.value;
    const audioBlob = await transcode({
      inputName: inputNameFor(props.filename, props.file.type),
      data: await fileBytes(props.file),
      outputName: `out.${target.ext}`,
      args: audioArgs({
        inputName: inputNameFor(props.filename, props.file.type),
        outputName: `out.${target.ext}`,
        trim,
        format: target,
      }),
      onProgress: (ratio) => (progress.value = ratio),
    });

    const noteParts = [`音频 ${target.label}`, `${trim.start}–${trim.end}s`];
    if (gain.value !== 1) noteParts.push(`音量 ${gain.value}`);
    if (fadeIn.value > 0) noteParts.push(`淡入 ${fadeIn.value}s`);
    if (fadeOut.value > 0) noteParts.push(`淡出 ${fadeOut.value}s`);
    const meta = { duration: `${span.value.toFixed(2)} s`, codec: target.codec };

    if (loopOn.value) {
      const sidecar = buildLoopSidecar(trim, { start: loopStart.value, end: loopEnd.value });
      const zip = zipFiles([
        { name: `audio.${target.ext}`, data: new Uint8Array(await audioBlob.arrayBuffer()) },
        { name: 'audio.loop.json', data: jsonBytes(sidecar) },
      ]);
      noteParts.push(`循环 ${sidecar.loopStart}–${sidecar.loopEnd}s`);
      emit('export', { blob: zip, ext: 'zip', format: 'ZIP', note: noteParts.join(' · '), meta });
    } else {
      emit('export', {
        blob: audioBlob,
        ext: target.ext,
        format: target.label.toUpperCase(),
        note: noteParts.join(' · '),
        meta,
      });
    }
  } catch (err) {
    toast((err as Error).message.split('\n')[0] || '转码失败', 'warn');
  } finally {
    working.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p
      v-if="decodeError"
      class="font-mono text-[10.5px] text-cyber-magenta leading-relaxed"
      data-testid="decode-error"
    >
      {{ decodeError }}<br />
      <span class="text-cyber-dim2">可在右侧「替换源文件」改用浏览器原生支持的格式。</span>
    </p>
    <WaveformStrip
      :peaks="peaks"
      :duration="duration"
      :start="start"
      :end="end"
      :loop-start="loopOn ? loopStart : null"
      :loop-end="loopOn ? loopEnd : null"
      @update:start="onStart"
      @update:end="onEnd"
    />

    <section class="flex flex-col gap-2">
      <div class="section-title"><span>裁剪</span><i></i></div>
      <div class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim">
        <span class="w-10 shrink-0">起点</span>
        <input
          type="range"
          :min="0"
          :max="duration || 1"
          step="0.01"
          class="flex-1 accent-cyber-cyan"
          :value="start"
          @input="onStart(Number(($event.target as HTMLInputElement).value))"
        />
        <span class="w-14 text-right text-cyber-text">{{ start.toFixed(2) }}s</span>
      </div>
      <div class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim">
        <span class="w-10 shrink-0">终点</span>
        <input
          type="range"
          :min="0"
          :max="duration || 1"
          step="0.01"
          class="flex-1 accent-cyber-cyan"
          :value="end"
          @input="onEnd(Number(($event.target as HTMLInputElement).value))"
        />
        <span class="w-14 text-right text-cyber-text">{{ end.toFixed(2) }}s</span>
      </div>
      <p class="font-mono text-[10px] text-cyber-dim2">
        区间 {{ span.toFixed(2) }}s / 原始 {{ duration.toFixed(2) }}s
      </p>
    </section>

    <section class="flex flex-col gap-2">
      <div class="section-title"><span>音量与淡入淡出</span><i></i></div>
      <NumberField
        label="音量"
        :model-value="gain"
        :min="0.1"
        :max="3"
        :step="0.05"
        @update:model-value="gain = $event"
      />
      <NumberField
        label="淡入"
        :model-value="fadeIn"
        :min="0"
        :max="5"
        :step="0.05"
        unit="s"
        @update:model-value="fadeIn = $event"
      />
      <NumberField
        label="淡出"
        :model-value="fadeOut"
        :min="0"
        :max="5"
        :step="0.05"
        unit="s"
        @update:model-value="fadeOut = $event"
      />
    </section>

    <section class="flex flex-col gap-2">
      <div class="section-title">
        <span>循环点</span><i></i>
        <button
          class="ml-auto font-mono text-[10px]"
          :class="loopOn ? 'text-cyber-cyan' : 'text-cyber-dim2 hover:text-cyber-text'"
          @click="loopOn = !loopOn"
        >
          {{ loopOn ? '已启用' : '未启用' }}
        </button>
      </div>
      <template v-if="loopOn">
        <NumberField
          label="循环起"
          :model-value="loopStart"
          :min="0"
          :max="span"
          :step="0.01"
          unit="s"
          @update:model-value="loopStart = $event"
        />
        <NumberField
          label="循环止"
          :model-value="loopEnd"
          :min="0"
          :max="span"
          :step="0.01"
          unit="s"
          @update:model-value="loopEnd = $event"
        />
        <p class="font-mono text-[10px] text-cyber-dim2">循环点相对产物时长写入 sidecar JSON</p>
      </template>
    </section>

    <section class="flex flex-col gap-2">
      <div class="section-title"><span>输出格式</span><i></i></div>
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="item in AUDIO_FORMATS"
          :key="item.key"
          class="chip"
          :class="formatKey === item.key ? 'chip-on' : ''"
          @click="formatKey = item.key"
        >
          {{ item.label }}
        </button>
      </div>
    </section>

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
      {{
        working
          ? `转码中 ${Math.round(progress * 100)}%`
          : loopOn
            ? '导出音频 + 循环 JSON（zip）'
            : `导出 ${format.label}`
      }}
    </button>
  </div>
</template>
