<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { Music, Package, Star, X } from 'lucide-vue-next';
import { ASSET_TYPE_LABEL, type Asset, type AssetVersion } from '../types';
import { LICENSE_LABEL } from '../../../data/labels';
import type { License } from '../../../types';
import { mediaUrl } from './media';
import {
  locatorHint,
  unknownHint,
  verifyPickedFile,
  verifyVersion,
  type VersionStatus,
} from '../editor/verify';
import { pickFile } from '../editor/source';
import { saveExport } from '../editor/save';
import { exportName, extensionFor } from '../editor/naming';
import { toast } from '../../../composables/useToast';
import { useEscapeLayer } from '../../../composables/useEscapeLayer';
import VersionRail from './VersionRail.vue';

const props = defineProps<{
  asset: Asset;
  activeVersion: AssetVersion;
  activeTag: string;
  versions: AssetVersion[];
  favorited: boolean;
  hasPrev: boolean;
  hasNext: boolean;
}>();

const emit = defineEmits<{
  close: [];
  'select-version': [tag: string];
  step: [dir: -1 | 1];
  'toggle-favorite': [];
  edit: [];
  process: [];
}>();

const root = ref<HTMLElement | null>(null);
const mediaEl = ref<HTMLVideoElement | HTMLAudioElement | null>(null);
const mediaError = ref(false);

// 仅 url 形态有可直接渲染的地址；句柄/文件名形态（P3 本地产物）走不可用态
const mediaSrc = computed(() => mediaUrl(props.activeVersion));
const sourceUrl = computed(() =>
  props.activeVersion.locator.kind === 'url' ? props.activeVersion.locator.url : null,
);

/** 图集类产物是 zip：媒体区无法渲染，走专门的说明面板 */
const isPackage = computed(() => props.activeVersion.format === 'ZIP');

// 换版本：先静音停播再换源，失败态复位
watch(mediaSrc, () => {
  mediaEl.value?.pause();
  mediaError.value = false;
});

// 版本有效性（惰性：打开浮层时校验一次，不轮询）
const statuses = ref<Record<string, VersionStatus>>({});

async function refreshStatuses() {
  const entries = await Promise.all(
    props.versions.map(async (v) => [v.tag, await verifyVersion(v)] as const),
  );
  statuses.value = Object.fromEntries(entries);
}

onMounted(() => {
  void refreshStatuses();
});

// 编辑产物写入后版本链会新增条目：不刷新就会一直显示「未校验」，
// 而句柄态其实当场就能判 valid
watch(
  () => props.versions,
  () => void refreshStatuses(),
);

/** 重新选择文件校验：比对文件名与 size/sha256，结果只用 toast 反馈，不改版本记录 */
async function recheck(tag: string) {
  const version = props.versions.find((v) => v.tag === tag);
  if (!version) return;
  const file = await pickFile();
  if (!file) return;
  const ok = await verifyPickedFile(version, file);
  toast(ok ? `${tag} 校验通过` : `${tag} 与记录不符（名称或内容已变更）`, ok ? 'ok' : 'warn');
}

/**
 * 保存当前版本到本地：走落盘通道（picker 优先 / 下载降级）并计算校验基准。
 * P3.1 不写版本记录——真正需要记录的是 P3.2 的编辑产物。
 */
// 3D 资产是 glTF + 外部 bin/贴图的多文件集合，单独存一份等于坏文件，故不允许
const canSave = computed(() => !!mediaSrc.value && props.asset.type !== 'MODEL');
const saveHint = computed(() => {
  if (props.asset.type === 'MODEL') return '3D 资源含外部依赖（bin / 贴图），P3 暂不支持单独导出';
  if (!mediaSrc.value) return '当前版本没有可读取的地址';
  return '保存到本地';
});

async function saveCurrent() {
  if (!mediaSrc.value) {
    toast('当前版本没有可读取的地址', 'warn');
    return;
  }
  try {
    const response = await fetch(mediaSrc.value);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const ext = extensionFor(mediaSrc.value, props.activeVersion.format, blob.type);
    const name = exportName(props.asset.name, props.activeTag, ext);
    const saved = await saveExport(blob, name);
    if (saved) toast(`已保存 ${name}`, 'ok');
  } catch {
    toast('无法读取资源（跨域或网络失败）', 'warn');
  }
}

useEscapeLayer(() => emit('close'));

let scrollY = 0;
let restoreFocus: HTMLElement | null = null;

function onKeydown(e: KeyboardEvent) {
  const tag = (e.target as HTMLElement | null)?.tagName ?? '';
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA';

  if (e.key === 'Tab') {
    trapFocus(e);
    return;
  }

  if (isTyping) return;

  // 方向键与侧栏竖直列表同向：上 = 更新，下 = 更旧
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (props.hasPrev) emit('step', -1);
    return;
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (props.hasNext) emit('step', 1);
    return;
  }

  if (e.key === ' ' && mediaEl.value && tag !== 'BUTTON') {
    e.preventDefault();
    if (mediaEl.value.paused) void mediaEl.value.play();
    else mediaEl.value.pause();
  }
}

/** 焦点陷阱：可聚焦元素少，Tab 到边界即回环 */
function trapFocus(e: KeyboardEvent) {
  const nodes = root.value?.querySelectorAll<HTMLElement>(
    'button:not([disabled]), a[href], audio, video, [tabindex]:not([tabindex="-1"])',
  );
  if (!nodes || nodes.length === 0) return;
  const list = Array.from(nodes);
  const first = list[0];
  const last = list[list.length - 1];
  const active = document.activeElement;

  if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  } else if (e.shiftKey && (active === first || active === root.value)) {
    e.preventDefault();
    last.focus();
  }
}

onMounted(() => {
  scrollY = window.scrollY;
  document.body.style.overflow = 'hidden';
  restoreFocus = document.activeElement as HTMLElement | null;
  root.value?.focus();
  window.addEventListener('keydown', onKeydown);
});

onUnmounted(() => {
  mediaEl.value?.pause();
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
    :aria-label="asset.name"
    tabindex="-1"
    class="fixed inset-0 z-[15000] flex items-center justify-center p-4 bg-[rgba(3,4,8,0.86)] backdrop-blur-sm outline-none"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-[1200px] max-h-[88vh] grid grid-cols-1 lg:grid-cols-[1fr_340px] border border-cyber-line bg-cyber-panel rounded-sm overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.8)]"
    >
      <!-- 媒体区 -->
      <div
        class="relative flex items-center justify-center bg-black/40 min-h-[260px] overflow-hidden"
      >
        <!-- 打包产物（精灵表 / 瓦片集 zip）：没有可渲染的媒体，明确说明而不是报「不可用」 -->
        <div
          v-if="isPackage"
          class="flex flex-col items-center gap-2 font-mono text-[11px] text-cyber-dim2 text-center px-6"
        >
          <Package class="w-8 h-8 text-cyber-magenta" />
          <span class="text-cyber-text">打包产物 · PNG + JSON</span>
          <span class="text-[10px]">解压后使用；资产库不解析压缩包内容</span>
          <span v-if="activeVersion.meta.resolution" class="text-[10px]">{{
            activeVersion.meta.resolution
          }}</span>
        </div>
        <template v-else-if="!mediaError && activeVersion && mediaSrc">
          <img
            v-if="asset.type === 'IMAGE'"
            :src="mediaSrc ?? undefined"
            :alt="asset.name"
            class="max-h-[80vh] max-w-full object-contain"
            @error="mediaError = true"
          />
          <video
            v-else-if="asset.type === 'VIDEO'"
            ref="mediaEl"
            :src="mediaSrc ?? undefined"
            controls
            playsinline
            class="max-h-[80vh] w-full"
            @error="mediaError = true"
          ></video>
          <audio
            v-else-if="asset.type === 'AUDIO'"
            ref="mediaEl"
            :src="mediaSrc ?? undefined"
            controls
            class="w-3/4"
            @error="mediaError = true"
          ></audio>
          <div
            v-else
            class="flex flex-col items-center gap-2 font-mono text-[11px] text-cyber-dim2"
          >
            <Music class="w-8 h-8" />
            <span>3D 预览未实现（P2 非目标）</span>
            <span class="text-[10px]"
              >{{ activeVersion.format }} · {{ activeVersion.meta.size }}</span
            >
          </div>
        </template>

        <div v-else class="flex flex-col items-center gap-2 font-mono text-[11px] text-center px-6">
          <span class="text-cyber-magenta tracking-widest">ERR_MEDIA_UNAVAILABLE</span>
          <span class="text-cyber-dim2 text-[10px]">{{
            sourceUrl ? '资源无法加载，可直接访问源地址' : '本地产物尚无可用地址，校验通过后可预览'
          }}</span>
          <a
            v-if="sourceUrl"
            :href="sourceUrl ?? undefined"
            target="_blank"
            rel="noreferrer"
            class="text-cyber-cyan hover:underline text-[11px]"
            >打开源地址 ↗</a
          >
        </div>
      </div>

      <!-- 元数据侧栏 -->
      <aside
        class="flex flex-col gap-4 p-5 border-t lg:border-t-0 lg:border-l border-cyber-line bg-cyber-panel overflow-y-auto"
      >
        <header class="flex items-start gap-2">
          <div class="flex flex-col gap-1 min-w-0">
            <h2 class="font-display text-[17px] font-bold text-white leading-tight">
              {{ asset.name }}
            </h2>
            <div class="flex items-center gap-1.5 font-mono text-[9.5px]">
              <span
                class="bg-cyber-cyan/10 text-cyber-cyan border border-cyber-cyan/30 rounded-sm px-1.5 py-0.5"
                >{{ ASSET_TYPE_LABEL[asset.type] }}</span
              >
              <span class="text-cyber-dim2 border border-cyber-line rounded-sm px-1.5 py-0.5">{{
                activeTag
              }}</span>
            </div>
          </div>
          <div class="flex items-center gap-1 ml-auto shrink-0">
            <button
              :class="favorited ? 'text-cyber-gold' : 'text-cyber-dim2 hover:text-cyber-gold'"
              class="p-1 rounded-sm transition-colors hover:bg-cyber-gold/10"
              :title="favorited ? '取消收藏' : '收藏'"
              @click="emit('toggle-favorite')"
            >
              <Star class="w-4 h-4" :fill="favorited ? 'currentColor' : 'none'" />
            </button>
            <button
              class="p-1 rounded-sm text-cyber-dim2 hover:text-cyber-magenta transition-colors hover:bg-white/5"
              title="关闭 (Esc)"
              @click="emit('close')"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </header>

        <VersionRail
          :versions="versions"
          :active-tag="activeTag"
          :statuses="statuses"
          @select="emit('select-version', $event)"
          @recheck="recheck"
        />

        <!-- 溯源护照 -->
        <section class="flex flex-col gap-2">
          <div
            class="flex items-center font-mono text-[10.5px] uppercase tracking-widest text-cyber-dim"
          >
            <span class="text-cyber-text font-semibold tracking-normal">来源</span>
            <div class="flex-1 h-px ml-2.5 bg-gradient-to-r from-cyber-line2 to-transparent"></div>
          </div>
          <dl class="grid grid-cols-[72px_1fr] gap-y-1 font-mono text-[10.5px]">
            <dt class="text-cyber-dim2">类型</dt>
            <dd class="text-cyber-text">{{ asset.source.type }}</dd>
            <template v-if="asset.source.engine">
              <dt class="text-cyber-dim2">引擎</dt>
              <dd class="text-cyber-text">{{ asset.source.engine }}</dd>
            </template>
            <template v-if="asset.source.account">
              <dt class="text-cyber-dim2">账号</dt>
              <dd class="text-cyber-text">{{ asset.source.account }}</dd>
            </template>
          </dl>
          <p
            v-if="asset.prompt"
            class="font-display text-[11px] leading-relaxed text-[#8892a4] whitespace-pre-line border-l border-cyber-line2 pl-2.5"
          >
            {{ asset.prompt }}
          </p>
        </section>

        <!-- 许可 -->
        <section v-if="asset.license" class="flex flex-col gap-2">
          <div
            class="flex items-center font-mono text-[10.5px] uppercase tracking-widest text-cyber-dim"
          >
            <span class="text-cyber-text font-semibold tracking-normal">许可</span>
            <div class="flex-1 h-px ml-2.5 bg-gradient-to-r from-cyber-line2 to-transparent"></div>
          </div>
          <div class="flex items-center gap-2 font-mono text-[11px]">
            <span
              class="bg-cyber-lime/10 text-cyber-lime border border-cyber-lime/30 rounded-sm px-1.5 py-0.5"
              >{{ LICENSE_LABEL[asset.license as License] ?? asset.license }}</span
            >
            <span v-if="asset.license === 'cc-by'" class="text-[10px] text-cyber-amber"
              >需署名</span
            >
          </div>
        </section>

        <!-- 版本元数据 -->
        <section v-if="activeVersion" class="flex flex-col gap-2">
          <div
            class="flex items-center font-mono text-[10.5px] uppercase tracking-widest text-cyber-dim"
          >
            <span class="text-cyber-text font-semibold tracking-normal">
              {{ activeTag }} 参数
            </span>
            <div class="flex-1 h-px ml-2.5 bg-gradient-to-r from-cyber-line2 to-transparent"></div>
          </div>
          <p class="font-mono text-[9.5px] leading-relaxed text-cyber-dim2">
            {{ locatorHint(activeVersion) }}
            <span v-if="(statuses[activeTag] ?? 'unknown') === 'unknown'" class="text-cyber-amber">
              · {{ unknownHint(activeVersion) }}
            </span>
          </p>
          <dl class="grid grid-cols-[72px_1fr] gap-y-1 font-mono text-[10.5px]">
            <dt class="text-cyber-dim2">格式</dt>
            <dd class="text-cyber-text">{{ activeVersion.format }}</dd>
            <template v-for="(value, key) in activeVersion.meta" :key="key">
              <dt class="text-cyber-dim2 truncate">{{ key }}</dt>
              <dd class="text-cyber-text truncate">{{ value }}</dd>
            </template>
          </dl>
        </section>

        <div class="mt-auto flex flex-col gap-2">
          <button
            v-if="asset.type === 'IMAGE'"
            class="w-full px-3 py-2 border border-cyber-magenta/40 text-cyber-magenta rounded-sm font-mono text-[11.5px] hover:bg-cyber-magenta/10 hover:border-cyber-magenta/70 transition-all"
            title="在本机编辑图像并写入新版本"
            @click="emit('edit')"
          >
            编辑图像
          </button>
          <button
            v-if="asset.type === 'AUDIO' || asset.type === 'VIDEO'"
            class="w-full px-3 py-2 border border-cyber-magenta/40 text-cyber-magenta rounded-sm font-mono text-[11.5px] hover:bg-cyber-magenta/10 hover:border-cyber-magenta/70 transition-all"
            title="裁剪 / 转码并写入新版本"
            @click="emit('process')"
          >
            {{ asset.type === 'AUDIO' ? '裁剪音频' : '裁剪视频' }}
          </button>
          <button
            class="w-full px-3 py-2 border border-cyber-line rounded-sm font-mono text-[11px] transition-all"
            :class="
              canSave
                ? 'text-cyber-dim hover:text-cyber-cyan hover:border-cyber-cyan/50 hover:bg-cyber-cyan/5'
                : 'text-cyber-dim2 border-cyber-line/60 cursor-not-allowed'
            "
            :disabled="!canSave"
            :title="saveHint"
            @click="saveCurrent"
          >
            保存当前版本到本地
          </button>
          <p v-if="!canSave" class="font-mono text-[9.5px] text-cyber-dim2">{{ saveHint }}</p>
          <p class="font-mono text-[9.5px] text-cyber-dim2 tracking-wider">
            {{ asset.projectRefs.length ? `关联项目 ${asset.projectRefs.length}` : '未关联项目' }}
          </p>
        </div>
      </aside>
    </div>
  </div>
</template>
