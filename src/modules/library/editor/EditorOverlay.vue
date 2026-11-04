<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { X } from 'lucide-vue-next';
import type { Asset, AssetVersion } from '../types';
import { saveExport } from './save';
import { exportName, nextTag } from './naming';
import { formatSpec, humanSize } from './geometry';
import { useImageEditor } from './useImageEditor';
import { mediaUrl } from '../preview/media';
import { decodeImage } from './exportImage';
import ImageStage from './ImageStage.vue';
import EditorControls from './EditorControls.vue';
import GameExportDialog from './GameExportDialog.vue';
import { toast } from '../../../composables/useToast';

const props = defineProps<{
  asset: Asset;
  /** 入口版本：可解析出地址时直接载入作为编辑源，否则要求本地导入 */
  version: AssetVersion | null;
}>();

const emit = defineEmits<{ close: []; commit: [version: AssetVersion] }>();

const editor = useImageEditor();
const {
  bitmap,
  sourceName,
  sourceSize,
  rotation,
  flipH,
  flipV,
  crop,
  aspect,
  out,
  ready,
  filterCss,
  summary,
  loading,
} = editor;

const saving = ref(false);
const root = ref<HTMLElement | null>(null);
const showGameExport = ref(false);
/** 游戏向导出的源图：当前编辑结果（裁切/滤镜已烘焙），由本组件负责回收 */
const gameImage = ref<ImageBitmap | null>(null);

async function openGameExport() {
  if (!ready.value) {
    toast('先载入一张图像', 'warn');
    return;
  }
  try {
    const rendered = await editor.render();
    if (!rendered) return;
    gameImage.value?.close();
    gameImage.value = await decodeImage(rendered.blob);
    showGameExport.value = true;
  } catch (err) {
    toast((err as Error).message || '无法生成当前图像', 'warn');
  }
}

function closeGameExport() {
  showGameExport.value = false;
  gameImage.value?.close();
  gameImage.value = null;
}

/** 句柄态（会话内刚导出的版本）经 mediaUrl 解析成 blob URL，因此可再次编辑 */
const sourceUrl = computed(() => (props.version ? mediaUrl(props.version) : null));

async function pickLocal() {
  const ok = await editor.chooseFile();
  if (!ok) toast('未能读取该图片', 'warn');
}

function onDrop(e: DragEvent) {
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    toast('只支持图片文件', 'warn');
    return;
  }
  void editor.loadFile(file).then((ok) => !ok && toast('未能读取该图片', 'warn'));
}

function localDate(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 导出产物 → 落盘 → 交给调用方写入版本链；取消保存则不产生半条记录 */
async function exportAndCommit() {
  if (!ready.value || saving.value) return;
  saving.value = true;
  try {
    const rendered = await editor.render();
    if (!rendered) return;
    const tag = nextTag(props.asset.versions.map((v) => v.tag));
    const spec = formatSpec(editor.format.value);
    const name = exportName(props.asset.name, tag, spec.ext);
    const saved = await saveExport(rendered.blob, name);
    if (!saved) {
      toast('已取消保存', 'info');
      return;
    }
    emit('commit', {
      tag,
      date: localDate(),
      note: summary.value,
      locator: saved.locator,
      integrity: saved.integrity,
      format: spec.label,
      meta: {
        resolution: `${rendered.size.w} × ${rendered.size.h}`,
        colorSpace: 'sRGB',
        size: humanSize(saved.integrity.size),
        source: sourceName.value,
      },
    });
    toast(`已导出并写入 ${tag}`, 'ok');
    emit('close');
  } catch (err) {
    toast((err as Error).message || '导出失败', 'warn');
  } finally {
    saving.value = false;
  }
}

let scrollY = 0;
let restoreFocus: HTMLElement | null = null;

function onKeydown(e: KeyboardEvent) {
  // 游戏向导出叠在上面时，Esc 归它：否则会连编辑器一起关掉
  if (showGameExport.value) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    emit('close');
  }
}

onMounted(async () => {
  scrollY = window.scrollY;
  document.body.style.overflow = 'hidden';
  restoreFocus = document.activeElement as HTMLElement | null;
  root.value?.focus();
  window.addEventListener('keydown', onKeydown);
  if (sourceUrl.value) {
    const ok = await editor.loadFromUrl(sourceUrl.value, `${props.version?.tag ?? ''} 源资源`);
    if (!ok) toast('源资源无法载入（跨域或网络失败），请改为本地导入', 'warn');
  }
});

onUnmounted(() => {
  document.body.style.overflow = '';
  window.scrollTo(0, scrollY);
  window.removeEventListener('keydown', onKeydown);
  editor.dispose();
  restoreFocus?.focus();
});
</script>

<template>
  <div
    ref="root"
    role="dialog"
    aria-modal="true"
    :aria-label="`编辑 ${asset.name}`"
    tabindex="-1"
    class="fixed inset-0 z-[16000] flex items-center justify-center p-4 bg-[rgba(3,4,8,0.94)] backdrop-blur-sm outline-none"
    @dragover.prevent
    @drop.prevent="onDrop"
  >
    <div
      class="w-full max-w-[1280px] max-h-[92vh] grid grid-cols-1 lg:grid-cols-[1fr_330px] border border-cyber-line bg-cyber-panel rounded-sm overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.8)]"
    >
      <div class="flex flex-col min-w-0 bg-black/40">
        <header
          class="flex items-center gap-3 px-5 py-3 border-b border-cyber-line font-mono text-[11px]"
        >
          <span class="text-cyber-cyan tracking-widest">EDITOR</span>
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

        <div class="flex-1 flex items-center justify-center p-6 overflow-auto">
          <ImageStage
            v-if="ready && bitmap"
            :bitmap="bitmap"
            :rotation="rotation"
            :flip-h="flipH"
            :flip-v="flipV"
            :crop="crop"
            :aspect="aspect"
            :filter-css="filterCss"
            @update:crop="editor.setCrop"
          />
          <div v-else class="flex flex-col items-center gap-3 text-center font-mono text-[11px]">
            <p class="text-cyber-dim">{{ loading ? '载入中…' : '选择一个本地图片开始编辑' }}</p>
            <button
              class="px-4 py-2 border border-cyber-cyan/50 text-cyber-cyan rounded-sm hover:bg-cyber-cyan/10 transition-colors"
              @click="pickLocal"
            >
              选择图片
            </button>
            <p class="text-cyber-dim2 text-[10px]">也可把图片拖到此区域</p>
          </div>
        </div>

        <footer
          class="flex items-center gap-3 px-5 py-2.5 border-t border-cyber-line font-mono text-[10.5px] text-cyber-dim"
        >
          <span>源 {{ sourceSize.w }}×{{ sourceSize.h }}</span>
          <span class="text-cyber-dim2">→</span>
          <span class="text-cyber-cyan">输出 {{ out.w }}×{{ out.h }}</span>
          <span class="ml-auto text-cyber-dim2 truncate max-w-[46%]">{{ summary }}</span>
        </footer>
      </div>

      <aside
        class="flex flex-col gap-4 p-5 border-t lg:border-t-0 lg:border-l border-cyber-line bg-cyber-panel overflow-y-auto"
      >
        <EditorControls :editor="editor" />

        <div class="mt-auto flex flex-col gap-2 pt-2">
          <button
            class="w-full px-3 py-1.5 border rounded-sm font-mono text-[10.5px] transition-all"
            :class="
              ready
                ? 'border-cyber-magenta/40 text-cyber-magenta hover:bg-cyber-magenta/10'
                : 'border-cyber-line text-cyber-dim2 cursor-not-allowed'
            "
            :disabled="!ready"
            @click="openGameExport"
          >
            游戏向导出（精灵表 / 瓦片集）
          </button>
          <button
            class="w-full px-3 py-2 border rounded-sm font-mono text-[11.5px] transition-all"
            :class="
              ready && !saving
                ? 'border-cyber-cyan/50 text-cyber-cyan hover:bg-cyber-cyan/10'
                : 'border-cyber-line text-cyber-dim2 cursor-not-allowed'
            "
            :disabled="!ready || saving"
            @click="exportAndCommit"
          >
            {{ saving ? '导出中…' : '导出并记入版本' }}
          </button>
          <button
            class="w-full px-3 py-1.5 font-mono text-[10.5px] text-cyber-dim2 hover:text-cyber-text transition-colors"
            @click="editor.resetEdits"
          >
            重置编辑参数
          </button>
        </div>
      </aside>
    </div>

    <GameExportDialog
      v-if="showGameExport"
      :asset="asset"
      :initial-image="gameImage"
      @close="closeGameExport"
      @commit="emit('commit', $event)"
    />
  </div>
</template>
