<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { Plus, Trash2, X } from 'lucide-vue-next';
import type { Asset, AssetVersion } from '../types';
import {
  buildSpritesheet,
  itemsFromNames,
  layoutAtlas,
  type AtlasItem,
  type AtlasLayout,
  type PackMode,
} from './atlas';
import { buildTileset, tilesetGrid, type Tileset } from './tileset';
import { paintAtlas, renderAtlas, renderSourcePng, type AtlasFrame } from './atlasRender';
import { jsonBytes, zipFiles } from './package';
import { exportName, nextTag } from './naming';
import { humanSize } from './geometry';
import { decodeImage } from './exportImage';
import { pickImages } from './source';
import { saveExport } from './save';
import { toast } from '../../../composables/useToast';

const props = defineProps<{
  asset: Asset;
  /** 编辑器当前图像（含裁切/滤镜），作为瓦片集默认源 */
  initialImage: ImageBitmap | null;
}>();

const emit = defineEmits<{ close: []; commit: [version: AssetVersion] }>();

type Mode = 'atlas' | 'tileset';
const mode = ref<Mode>('atlas');
const busy = ref(false);
const root = ref<HTMLElement | null>(null);

// ── 精灵表 ─────────────────────────────────────────────
interface Entry {
  name: string;
  bitmap: ImageBitmap;
}

const entries = ref<Entry[]>([]);
const packMode = ref<PackMode>('maxrects');
const padding = ref(2);
const maxSize = ref(2048);
const atlasCanvas = ref<HTMLCanvasElement | null>(null);

interface AtlasResult {
  error: string | null;
  layout: AtlasLayout | null;
  items: AtlasItem[];
}

const atlasResult = computed<AtlasResult>(() => {
  if (entries.value.length === 0) return { error: '先选择若干张图片', layout: null, items: [] };
  try {
    // itemsFromNames 与 entries 同序且已去重：第 i 个 item 对应第 i 个 entry
    const items = itemsFromNames(
      entries.value.map((entry) => entry.name),
      entries.value.map((entry) => ({ w: entry.bitmap.width, h: entry.bitmap.height })),
    );
    const layout = layoutAtlas(items, {
      mode: packMode.value,
      padding: padding.value,
      maxSize: maxSize.value,
    });
    return { error: null, layout, items };
  } catch (err) {
    return { error: (err as Error).message, layout: null, items: [] };
  }
});

/** placement.name → 源位图：按名字回查同序 items 的下标，避免重名歧义 */
const atlasFrames = computed<AtlasFrame[]>(() => {
  const { layout, items } = atlasResult.value;
  if (!layout) return [];
  const bitmapByName = new Map(items.map((item, i) => [item.name, entries.value[i]?.bitmap]));
  return layout.placements.flatMap((placement) => {
    const bitmap = bitmapByName.get(placement.name);
    return bitmap ? [{ placement, bitmap }] : [];
  });
});

// ── 瓦片集 ─────────────────────────────────────────────
const source = ref<ImageBitmap | null>(props.initialImage);
const tileW = ref(32);
const tileH = ref(32);
const margin = ref(0);
const spacing = ref(0);
const gridCanvas = ref<HTMLCanvasElement | null>(null);

const tilesetResult = computed<{ error: string | null; value: Tileset | null }>(() => {
  if (!source.value) return { error: '需要一张源图', value: null };
  try {
    return {
      error: null,
      value: buildTileset({
        image: 'tileset.png',
        imageW: source.value.width,
        imageH: source.value.height,
        tileW: tileW.value,
        tileH: tileH.value,
        margin: margin.value,
        spacing: spacing.value,
      }),
    };
  } catch (err) {
    return { error: (err as Error).message, value: null };
  }
});

const grid = computed(() => {
  if (!source.value) return { columns: 0, rows: 0 };
  return tilesetGrid({
    imageW: source.value.width,
    imageH: source.value.height,
    tileW: tileW.value,
    tileH: tileH.value,
    margin: margin.value,
    spacing: spacing.value,
  });
});

/** 预览：源图 + 切分线，坐标与 JSON 完全同源 */
function paintGrid() {
  const canvas = gridCanvas.value;
  const bitmap = source.value;
  if (!canvas || !bitmap) return;
  if (canvas.width !== bitmap.width) canvas.width = bitmap.width;
  if (canvas.height !== bitmap.height) canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  const value = tilesetResult.value.value;
  if (!value) return;
  ctx.strokeStyle = 'rgba(0,240,255,0.75)';
  ctx.lineWidth = Math.max(1, Math.round(bitmap.width / 400));
  for (const tile of value.tiles) {
    ctx.strokeRect(tile.x + 0.5, tile.y + 0.5, tile.w - 1, tile.h - 1);
  }
}

function paintAtlasPreview() {
  const canvas = atlasCanvas.value;
  const layout = atlasResult.value.layout;
  if (!canvas || !layout) return;
  paintAtlas(canvas, atlasFrames.value, layout);
}

watch([atlasResult, atlasFrames, atlasCanvas], () => paintAtlasPreview());
watch([tilesetResult, gridCanvas], () => paintGrid());

async function addImages() {
  const files = await pickImages();
  if (files.length === 0) return;
  for (const file of files) await loadEntry(file);
}

async function loadEntry(file: File) {
  try {
    entries.value.push({ name: file.name, bitmap: await decodeImage(file) });
  } catch {
    toast(`${file.name} 无法解码`, 'warn');
  }
}

function onDrop(e: DragEvent) {
  const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
  files.forEach((file) => void loadEntry(file));
}

function removeEntry(index: number) {
  entries.value.splice(index, 1);
}

const canExport = computed(() => {
  if (busy.value) return false;
  return mode.value === 'atlas' ? !atlasResult.value.error : !tilesetResult.value.error;
});

function localDate(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function exportPackage() {
  if (!canExport.value) return;
  busy.value = true;
  try {
    const tag = nextTag(props.asset.versions.map((v) => v.tag));
    let blob: Blob;
    let note: string;
    let resolution: string;

    if (mode.value === 'atlas') {
      const { layout } = atlasResult.value;
      if (!layout) throw new Error('布局失败');
      const png = await renderAtlas(atlasFrames.value, layout);
      blob = zipFiles([
        { name: 'atlas.png', data: new Uint8Array(await png.arrayBuffer()) },
        { name: 'atlas.json', data: jsonBytes(buildSpritesheet(layout, 'atlas.png')) },
      ]);
      note = `精灵表 ${layout.placements.length} 帧 · ${packMode.value === 'grid' ? '网格' : '紧凑装箱'}`;
      resolution = `${layout.width} × ${layout.height}`;
    } else {
      const value = tilesetResult.value.value;
      if (!value || !source.value) throw new Error('切分失败');
      const png = await renderSourcePng(source.value);
      blob = zipFiles([
        { name: 'tileset.png', data: new Uint8Array(await png.arrayBuffer()) },
        { name: 'tileset.json', data: jsonBytes(value) },
      ]);
      note = `瓦片集 ${value.columns}×${value.rows} · ${tileW.value}×${tileH.value}`;
      resolution = `${source.value.width} × ${source.value.height}`;
    }

    const name = exportName(props.asset.name, tag, 'zip');
    const saved = await saveExport(blob, name);
    if (!saved) {
      toast('已取消保存', 'info');
      return;
    }
    emit('commit', {
      tag,
      date: localDate(),
      note,
      locator: saved.locator,
      integrity: saved.integrity,
      format: 'ZIP',
      meta: { resolution, size: humanSize(saved.integrity.size) },
    });
    toast(`已导出并写入 ${tag}`, 'ok');
    emit('close');
  } catch (err) {
    toast((err as Error).message || '导出失败', 'warn');
  } finally {
    busy.value = false;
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

onMounted(() => {
  scrollY = window.scrollY;
  restoreFocus = document.activeElement as HTMLElement | null;
  root.value?.focus();
  window.addEventListener('keydown', onKeydown);
});

onUnmounted(() => {
  window.scrollTo(0, scrollY);
  window.removeEventListener('keydown', onKeydown);
  // 导入的位图归本组件所有；initialImage 归编辑器，不能在这里关掉
  entries.value.forEach((entry) => entry.bitmap.close());
  restoreFocus?.focus();
});
</script>

<template>
  <div
    ref="root"
    role="dialog"
    aria-modal="true"
    :aria-label="`游戏向导出 ${asset.name}`"
    tabindex="-1"
    class="fixed inset-0 z-[17000] flex items-center justify-center p-4 bg-[rgba(3,4,8,0.94)] backdrop-blur-sm outline-none"
    @dragover.prevent
    @drop.prevent="onDrop"
  >
    <div
      class="w-full max-w-[1180px] max-h-[90vh] grid grid-cols-1 lg:grid-cols-[1fr_330px] border border-cyber-line bg-cyber-panel rounded-sm overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.8)]"
    >
      <div class="flex flex-col min-w-0 bg-black/40">
        <header
          class="flex items-center gap-3 px-5 py-3 border-b border-cyber-line font-mono text-[11px]"
        >
          <span class="text-cyber-cyan tracking-widest">GAME EXPORT</span>
          <div class="flex gap-1.5">
            <button
              class="chip"
              :class="mode === 'atlas' ? 'chip-on' : 'chip-off'"
              @click="mode = 'atlas'"
            >
              精灵表
            </button>
            <button
              class="chip"
              :class="mode === 'tileset' ? 'chip-on' : 'chip-off'"
              @click="mode = 'tileset'"
            >
              瓦片集
            </button>
          </div>
          <button
            class="ml-auto p-1 text-cyber-dim2 hover:text-cyber-magenta hover:bg-white/5 rounded-sm transition-colors"
            title="关闭 (Esc)"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </header>

        <div class="flex-1 flex flex-col items-center justify-center gap-3 p-6 overflow-auto">
          <canvas
            v-if="mode === 'atlas' && atlasResult.layout"
            ref="atlasCanvas"
            class="block max-w-full max-h-[52vh] w-auto h-auto border border-cyber-line/60 [image-rendering:pixelated]"
          ></canvas>
          <p
            v-else-if="mode === 'atlas'"
            class="font-mono text-[11px] text-cyber-dim2"
            data-testid="atlas-hint"
          >
            {{ atlasResult.error }}
          </p>

          <canvas
            v-if="mode === 'tileset' && source"
            ref="gridCanvas"
            class="block max-w-full max-h-[52vh] w-auto h-auto border border-cyber-line/60 [image-rendering:pixelated]"
          ></canvas>
          <p
            v-else-if="mode === 'tileset'"
            class="font-mono text-[11px] text-cyber-dim2"
            data-testid="tileset-hint"
          >
            先在编辑器中载入图像，再切分
          </p>
        </div>

        <footer
          class="flex items-center gap-3 px-5 py-2.5 border-t border-cyber-line font-mono text-[10.5px] text-cyber-dim"
        >
          <template v-if="mode === 'atlas'">
            <span>{{ entries.length }} 帧</span>
            <span class="text-cyber-dim2">→</span>
            <span class="text-cyber-cyan"
              >{{ atlasResult.layout?.width ?? 0 }}×{{ atlasResult.layout?.height ?? 0 }}</span
            >
          </template>
          <template v-else>
            <span>{{ grid.columns }} × {{ grid.rows }}</span>
            <span class="text-cyber-dim2">→</span>
            <span class="text-cyber-cyan">{{ grid.columns * grid.rows }} 个瓦片</span>
          </template>
          <span class="ml-auto text-cyber-dim2">产物：PNG + JSON 打包为 zip</span>
        </footer>
      </div>

      <aside
        class="flex flex-col gap-4 p-5 border-t lg:border-t-0 lg:border-l border-cyber-line bg-cyber-panel overflow-y-auto"
      >
        <template v-if="mode === 'atlas'">
          <section class="flex flex-col gap-2">
            <div class="section-title"><span>素材</span><i></i></div>
            <button class="chip chip-off flex items-center justify-center gap-1" @click="addImages">
              <Plus class="w-3 h-3" />选择图片（可多选）
            </button>
            <ul v-if="entries.length" class="flex flex-col gap-1">
              <li
                v-for="(entry, index) in entries"
                :key="`${entry.name}-${index}`"
                class="flex items-center gap-2 font-mono text-[10px] text-cyber-dim"
              >
                <span class="truncate">{{ entry.name }}</span>
                <span class="ml-auto shrink-0 text-cyber-dim2"
                  >{{ entry.bitmap.width }}×{{ entry.bitmap.height }}</span
                >
                <button class="shrink-0 hover:text-cyber-magenta" @click="removeEntry(index)">
                  <Trash2 class="w-3 h-3" />
                </button>
              </li>
            </ul>
            <p v-else class="font-mono text-[10px] text-cyber-dim2">也可把图片拖到左侧区域</p>
          </section>

          <section class="flex flex-col gap-2">
            <div class="section-title"><span>布局</span><i></i></div>
            <div class="flex gap-1.5">
              <button
                class="chip"
                :class="packMode === 'maxrects' ? 'chip-on' : 'chip-off'"
                @click="packMode = 'maxrects'"
              >
                紧凑装箱
              </button>
              <button
                class="chip"
                :class="packMode === 'grid' ? 'chip-on' : 'chip-off'"
                @click="packMode = 'grid'"
              >
                网格
              </button>
            </div>
            <label class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim">
              <span class="w-10 shrink-0">间距</span>
              <input
                v-model.number="padding"
                type="range"
                min="0"
                max="16"
                class="flex-1 accent-cyber-cyan"
              />
              <span class="w-8 text-right text-cyber-text">{{ padding }}</span>
            </label>
            <label class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim">
              <span class="w-10 shrink-0">上限</span>
              <input
                v-model.number="maxSize"
                type="range"
                min="256"
                max="4096"
                step="256"
                class="flex-1 accent-cyber-cyan"
              />
              <span class="w-10 text-right text-cyber-text">{{ maxSize }}</span>
            </label>
            <p v-if="atlasResult.error" class="font-mono text-[10px] text-cyber-magenta">
              {{ atlasResult.error }}
            </p>
          </section>
        </template>

        <template v-else>
          <section class="flex flex-col gap-2">
            <div class="section-title"><span>切分参数</span><i></i></div>
            <label class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim">
              <span class="w-10 shrink-0">宽</span>
              <input v-model.number="tileW" type="number" min="1" class="num-input" />
            </label>
            <label class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim">
              <span class="w-10 shrink-0">高</span>
              <input v-model.number="tileH" type="number" min="1" class="num-input" />
            </label>
            <label class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim">
              <span class="w-10 shrink-0">留白</span>
              <input v-model.number="margin" type="number" min="0" class="num-input" />
            </label>
            <label class="flex items-center gap-2 font-mono text-[10.5px] text-cyber-dim">
              <span class="w-10 shrink-0">间隔</span>
              <input v-model.number="spacing" type="number" min="0" class="num-input" />
            </label>
            <p v-if="tilesetResult.error" class="font-mono text-[10px] text-cyber-magenta">
              {{ tilesetResult.error }}
            </p>
          </section>
        </template>

        <div class="mt-auto flex flex-col gap-2 pt-2">
          <button
            class="w-full px-3 py-2 border rounded-sm font-mono text-[11.5px] transition-all"
            :class="
              canExport
                ? 'border-cyber-cyan/50 text-cyber-cyan hover:bg-cyber-cyan/10'
                : 'border-cyber-line text-cyber-dim2 cursor-not-allowed'
            "
            :disabled="!canExport"
            @click="exportPackage"
          >
            {{ busy ? '打包中…' : '导出 zip 并记入版本' }}
          </button>
        </div>
      </aside>
    </div>
  </div>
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

.num-input {
  width: 100%;
  padding: 4px 8px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--color-cyber-text);
  background: var(--color-cyber-panel2);
  border: 1px solid var(--color-cyber-line);
  border-radius: 2px;
  outline: none;
}

.num-input:focus {
  border-color: rgb(0 240 255 / 50%);
}
</style>
