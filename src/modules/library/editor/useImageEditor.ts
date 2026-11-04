import { computed, ref, shallowRef } from 'vue';
import {
  clampCrop,
  cropForAspect,
  cropWithAspect,
  cssFilter,
  editSummary,
  formatSpec,
  fullCrop,
  orientedSize,
  outputSize,
  ratioOf,
  scaledSize,
  type AspectKey,
  type CropRect,
  type FilterState,
  type OutputFormat,
  type Rotation,
  type ScaleMode,
  type Size,
} from './geometry';
import { decodeImage, renderEdit } from './exportImage';
import { pickFile } from './source';

/**
 * 图像编辑态：源位图 + 变换参数 + 导出。
 * 坐标系与 geometry.ts 一致（裁切框在朝向坐标系内）；不改 hash、不落库——
 * 编辑中的状态不适合分享，产物由调用方写成新版本。
 */
export function useImageEditor() {
  const bitmap = shallowRef<ImageBitmap | null>(null);
  const sourceName = ref('');
  const sourceSize = ref<Size>({ w: 0, h: 0 });
  const rotation = ref<Rotation>(0);
  const flipH = ref(false);
  const flipV = ref(false);
  const aspect = ref<AspectKey>('free');
  const crop = ref<CropRect>({ x: 0, y: 0, w: 0, h: 0 });
  /** null = 1×；任何倍率都相对裁切尺寸，避免裁切后输出尺寸脱节 */
  const scaleFactor = ref<number | null>(null);
  const scaleMode = ref<ScaleMode>('bilinear');
  const filter = ref<FilterState>({ brightness: 100, contrast: 100, saturate: 100 });
  const format = ref<OutputFormat>('png');
  const quality = ref(0.92);
  const loading = ref(false);

  const oriented = computed(() => orientedSize(sourceSize.value, rotation.value));
  const out = computed<Size>(() =>
    scaleFactor.value ? scaledSize(crop.value, scaleFactor.value) : outputSize(crop.value, null),
  );
  const ready = computed(() => !!bitmap.value);
  const isLossy = computed(() => formatSpec(format.value).lossy);
  const filterCss = computed(() => cssFilter(filter.value));
  const summary = computed(() =>
    editSummary({
      crop: crop.value,
      oriented: oriented.value,
      rotation: rotation.value,
      flipH: flipH.value,
      flipV: flipV.value,
      out: out.value,
      scaleMode: scaleMode.value,
      filter: filter.value,
    }),
  );

  function resetCrop() {
    const ratio = ratioOf(aspect.value);
    crop.value = ratio ? cropForAspect(ratio, oriented.value) : fullCrop(oriented.value);
  }

  function resetEdits() {
    rotation.value = 0;
    flipH.value = false;
    flipV.value = false;
    aspect.value = 'free';
    scaleFactor.value = null;
    scaleMode.value = 'bilinear';
    filter.value = { brightness: 100, contrast: 100, saturate: 100 };
    format.value = 'png';
    quality.value = 0.92;
    resetCrop();
  }

  function applyBitmap(next: ImageBitmap, name: string) {
    bitmap.value?.close();
    bitmap.value = next;
    sourceName.value = name;
    sourceSize.value = { w: next.width, h: next.height };
    resetEdits();
  }

  async function loadFile(file: File): Promise<boolean> {
    loading.value = true;
    try {
      applyBitmap(await decodeImage(file), file.name);
      return true;
    } catch {
      return false;
    } finally {
      loading.value = false;
    }
  }

  /** 从地址载入：必须先 fetch 成 Blob，直接给画布 URL 会污染画布（跨域） */
  async function loadFromUrl(url: string, name = '远程资源'): Promise<boolean> {
    loading.value = true;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      applyBitmap(await decodeImage(await response.blob()), name);
      return true;
    } catch {
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function chooseFile(): Promise<boolean> {
    const file = await pickFile();
    return file ? await loadFile(file) : false;
  }

  function setRotation(next: Rotation) {
    rotation.value = next;
    scaleFactor.value = null;
    resetCrop();
  }

  function rotateBy(delta: 90 | -90) {
    const next = ((rotation.value + delta + 360) % 360) as Rotation;
    setRotation(next);
  }

  function setAspect(key: AspectKey) {
    aspect.value = key;
    resetCrop();
  }

  function setCrop(next: CropRect) {
    const ratio = ratioOf(aspect.value);
    crop.value = ratio
      ? cropWithAspect(next, ratio, oriented.value)
      : clampCrop(next, oriented.value);
  }

  function setScaleFactor(factor: number | null) {
    scaleFactor.value = factor;
  }

  function setScaleMode(mode: ScaleMode) {
    scaleMode.value = mode;
  }

  function setFormat(next: OutputFormat) {
    format.value = next;
  }

  function setQuality(value: number) {
    quality.value = value;
  }

  function toggleFlipH() {
    flipH.value = !flipH.value;
  }

  function toggleFlipV() {
    flipV.value = !flipV.value;
  }

  function resetFilter() {
    filter.value = { brightness: 100, contrast: 100, saturate: 100 };
  }

  function setFilter(key: keyof FilterState, value: number) {
    filter.value = { ...filter.value, [key]: value };
  }

  async function render() {
    if (!bitmap.value) return null;
    return await renderEdit({
      bitmap: bitmap.value,
      rotation: rotation.value,
      flipH: flipH.value,
      flipV: flipV.value,
      crop: crop.value,
      scale: out.value,
      scaleMode: scaleMode.value,
      filter: filter.value,
      format: format.value,
      quality: quality.value,
    });
  }

  function dispose() {
    bitmap.value?.close();
    bitmap.value = null;
    sourceName.value = '';
    sourceSize.value = { w: 0, h: 0 };
  }

  return {
    bitmap,
    sourceName,
    sourceSize,
    rotation,
    flipH,
    flipV,
    aspect,
    crop,
    scaleFactor,
    scaleMode,
    filter,
    format,
    quality,
    loading,
    oriented,
    out,
    ready,
    isLossy,
    filterCss,
    summary,
    loadFile,
    loadFromUrl,
    chooseFile,
    setRotation,
    rotateBy,
    setAspect,
    setCrop,
    setScaleFactor,
    setScaleMode,
    setFormat,
    setQuality,
    toggleFlipH,
    toggleFlipV,
    resetFilter,
    setFilter,
    resetEdits,
    resetCrop,
    render,
    dispose,
  };
}
