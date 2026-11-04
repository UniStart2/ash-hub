<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { FileAudio, X } from 'lucide-vue-next';
import type { Asset, AssetVersion } from '../types';
import { mediaUrl } from '../preview/media';
import { exportName, nextTag } from './naming';
import { saveExport } from './save';
import { pickFile } from './source';
import { onCoreProgress } from './coreLoader';
import { FFMPEG_PAYLOAD_HINT, isFfmpegReady, loadFfmpeg } from './ffmpeg';
import { humanSize } from './geometry';
import AudioTrimPanel from './AudioTrimPanel.vue';
import VideoTrimPanel from './VideoTrimPanel.vue';
import type { MediaPayload } from './mediaPayload';
import { toast } from '../../../composables/useToast';

const props = defineProps<{ asset: Asset; version: AssetVersion | null }>();
const emit = defineEmits<{ close: []; commit: [version: AssetVersion] }>();

const root = ref<HTMLElement | null>(null);
const source = ref<Blob | null>(null);
const sourceName = ref('');
const loading = ref(true);
const saving = ref(false);
const engineReady = ref(isFfmpegReady());
const engineLoading = ref(false);
const engineRatio = ref(0);
const engineLoaded = ref(0);
const engineTotal = ref(0);
const engineFromCache = ref(false);

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

const isAudio = computed(() => props.asset.type === 'AUDIO');

function nameFromUrl(url: string): string {
  try {
    const base = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
    return base || 'source';
  } catch {
    return 'source';
  }
}

async function loadFromVersion() {
  const url = props.version ? mediaUrl(props.version) : null;
  if (!url) {
    loading.value = false;
    return;
  }
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    source.value = await response.blob();
    sourceName.value = nameFromUrl(url);
  } catch {
    toast('源资源无法读取（跨域或网络失败），请改为本地导入', 'warn');
  } finally {
    loading.value = false;
  }
}

async function importLocal() {
  const file = await pickFile();
  if (!file) return;
  source.value = file;
  sourceName.value = file.name;
  loading.value = false;
}

function localDate(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function onExport(payload: MediaPayload) {
  if (saving.value) return;
  saving.value = true;
  try {
    const tag = nextTag(props.asset.versions.map((v) => v.tag));
    const name = exportName(props.asset.name, tag, payload.ext);
    const saved = await saveExport(payload.blob, name);
    if (!saved) {
      toast('已取消保存', 'info');
      return;
    }
    emit('commit', {
      tag,
      date: localDate(),
      note: payload.note,
      locator: saved.locator,
      integrity: saved.integrity,
      format: payload.format,
      meta: { ...payload.meta, size: humanSize(saved.integrity.size) },
    });
    toast(`已导出并写入 ${tag}`, 'ok');
    emit('close');
  } catch (err) {
    toast((err as Error).message || '保存失败', 'warn');
  } finally {
    saving.value = false;
  }
}

/** 导出前先确认引擎可用：首次会下载 32 MB，给用户一个明确的等待理由与进度 */
async function prepareEngine() {
  if (engineReady.value || engineLoading.value) return;
  engineLoading.value = true;
  try {
    toast(`正在加载转码引擎（${FFMPEG_PAYLOAD_HINT}）`, 'info');
    await loadFfmpeg();
    engineReady.value = true;
  } catch (err) {
    toast((err as Error).message || '引擎加载失败', 'warn');
  } finally {
    engineLoading.value = false;
  }
}

let scrollY = 0;
let restoreFocus: HTMLElement | null = null;

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault();
    emit('close');
  }
}

let unsubscribeProgress: (() => void) | null = null;

onMounted(async () => {
  // 预加载按钮与面板内导出共用同一条下载：订阅模块级进度，两个入口都看得到
  unsubscribeProgress = onCoreProgress((state) => {
    engineRatio.value = state.ratio;
    engineLoaded.value = state.loaded;
    engineTotal.value = state.total;
    engineFromCache.value = state.fromCache;
    if (state.done) engineReady.value = true;
  });
  scrollY = window.scrollY;
  document.body.style.overflow = 'hidden';
  restoreFocus = document.activeElement as HTMLElement | null;
  root.value?.focus();
  window.addEventListener('keydown', onKeydown);
  await loadFromVersion();
});

onUnmounted(() => {
  unsubscribeProgress?.();
  document.body.style.overflow = '';
  window.scrollTo(0, scrollY);
  window.removeEventListener('keydown', onKeydown);
  restoreFocus?.focus();
});
</script>

<template>
  <div
    ref="root"
    role="dialog"
    aria-modal="true"
    :aria-label="`处理 ${asset.name}`"
    tabindex="-1"
    class="fixed inset-0 z-[16500] flex items-center justify-center p-4 bg-[rgba(3,4,8,0.94)] backdrop-blur-sm outline-none"
  >
    <div
      class="w-full max-w-[1100px] max-h-[92vh] grid grid-cols-1 lg:grid-cols-[1fr_340px] border border-cyber-line bg-cyber-panel rounded-sm overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.8)]"
    >
      <div class="flex flex-col min-w-0 bg-black/40">
        <header
          class="flex items-center gap-3 px-5 py-3 border-b border-cyber-line font-mono text-[11px]"
        >
          <span class="text-cyber-cyan tracking-widest"
            >{{ isAudio ? 'AUDIO' : 'VIDEO' }} TRIM</span
          >
          <span class="text-cyber-text truncate">{{ asset.name }}</span>
          <span v-if="sourceName" class="text-cyber-dim2 truncate">· {{ sourceName }}</span>
          <button
            class="ml-auto p-1 text-cyber-dim2 hover:text-cyber-magenta hover:bg-white/5 rounded-sm transition-colors"
            title="关闭 (Esc)"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </header>

        <div class="flex-1 flex flex-col justify-center p-6 overflow-auto">
          <p v-if="loading" class="font-mono text-[11px] text-cyber-dim">载入源资源…</p>
          <template v-else-if="source">
            <AudioTrimPanel
              v-if="isAudio"
              :file="source"
              :filename="sourceName"
              @export="onExport"
            />
            <VideoTrimPanel v-else :file="source" :filename="sourceName" @export="onExport" />
          </template>
          <div v-else class="flex flex-col items-center gap-3 font-mono text-[11px] text-center">
            <FileAudio class="w-8 h-8 text-cyber-dim2" />
            <p class="text-cyber-dim">当前版本没有可读取的源，请从本地导入</p>
            <button
              class="px-4 py-2 border border-cyber-cyan/50 text-cyber-cyan rounded-sm hover:bg-cyber-cyan/10 transition-colors"
              @click="importLocal"
            >
              选择文件
            </button>
          </div>
        </div>
      </div>

      <aside
        class="flex flex-col gap-3 p-5 border-t lg:border-t-0 lg:border-l border-cyber-line bg-cyber-panel overflow-y-auto font-mono text-[10.5px] text-cyber-dim"
      >
        <div class="section-title"><span>转码引擎</span><i></i></div>
        <p class="leading-relaxed">
          ffmpeg.wasm（GPL-3.0 组件，见 THIRD-PARTY-NOTICES）在首次转码时加载， 单线程构建。
        </p>
        <p :class="engineReady ? 'text-cyber-lime' : 'text-cyber-amber'">
          {{ engineReady ? '已就绪' : FFMPEG_PAYLOAD_HINT }}
        </p>
        <div v-if="!engineReady && (engineLoading || engineRatio > 0)" class="flex flex-col gap-1">
          <div class="h-1 overflow-hidden rounded-sm bg-cyber-line">
            <div
              class="h-full bg-cyber-cyan transition-[width] duration-200"
              :style="{ width: `${Math.round(engineRatio * 100)}%` }"
            ></div>
          </div>
          <p class="text-[9.5px] text-cyber-dim2" data-testid="engine-progress">
            <template v-if="engineFromCache">缓存命中 · {{ mb(engineTotal) }} MB</template>
            <template v-else>{{ mb(engineLoaded) }} / {{ mb(engineTotal) }} MB</template>
            · {{ Math.round(engineRatio * 100) }}%
          </p>
        </div>
        <button v-if="!engineReady" class="chip text-center" @click="prepareEngine">
          {{ engineLoading ? '加载中…' : '现在预加载' }}
        </button>

        <div class="section-title mt-2"><span>源</span><i></i></div>
        <button class="chip" @click="importLocal">替换源文件</button>
        <p class="text-cyber-dim2 leading-relaxed">
          源文件只在本页内存中处理，不上传、不写 localStorage；产物经保存通道落盘后写入版本链。
        </p>
      </aside>
    </div>
  </div>
</template>
