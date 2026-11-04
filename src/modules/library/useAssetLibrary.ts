import { computed, ref } from 'vue';
import type { Asset, AssetType } from './types';
import type { AssetRepository } from './repository';
import { filterAssets } from './filters';
import { readJson, STORAGE_KEYS } from '../../lib/storage';
import { toPlain } from '../../lib/plain';

/**
 * 资产库列表状态：搜索 / 类型与标签筛选 / 收藏。
 * 与发现域 useSiteCatalog 同构但完全隔离：收藏键 ash-hub_assets_favs，
 * 数据经 Repository 异步载入（P1 为 mock 实现，切换实现时本文件不动）。
 */
export function useAssetLibrary(repo: AssetRepository) {
  const assets = ref<Asset[]>([]);
  const loaded = ref(false);
  const search = ref('');
  const activeTypes = ref<AssetType[]>([]);
  const activeTags = ref<string[]>([]);
  const favOnly = ref(false);
  const favorites = ref<string[]>(readJson(STORAGE_KEYS.assetFavs, []));

  void repo.list().then((list) => {
    assets.value = list;
    loaded.value = true;
  });

  /** 全部出现过的标签及频次，供筛选面板渲染（不重复发明标签管理） */
  const tagCounts = computed(() => {
    const counts: Record<string, number> = {};
    assets.value.forEach((a) => a.tags.forEach((t) => (counts[t] = (counts[t] ?? 0) + 1)));
    return counts;
  });

  const filteredAssets = computed(() =>
    filterAssets(assets.value, {
      search: search.value,
      types: activeTypes.value,
      tags: activeTags.value,
      favOnly: favOnly.value,
      favorites: favorites.value,
    }),
  );

  function toggleType(t: AssetType) {
    const i = activeTypes.value.indexOf(t);
    if (i > -1) activeTypes.value.splice(i, 1);
    else activeTypes.value.push(t);
  }

  function toggleTag(t: string) {
    const i = activeTags.value.indexOf(t);
    if (i > -1) activeTags.value.splice(i, 1);
    else activeTags.value.push(t);
  }

  function toggleFav(uuid: string) {
    const i = favorites.value.indexOf(uuid);
    if (i > -1) favorites.value.splice(i, 1);
    else favorites.value.push(uuid);
    localStorage.setItem(STORAGE_KEYS.assetFavs, JSON.stringify(favorites.value));
  }

  function resetFilters() {
    search.value = '';
    activeTypes.value = [];
    activeTags.value = [];
    favOnly.value = false;
  }

  /**
   * 写回资产并同步内存列表。仓储 put 为 upsert（rev 自增），
   * 冲突分支在本地实现中不会出现，远程实现启用后在此接冲突策略。
   */
  async function saveAsset(asset: Asset): Promise<Asset | null> {
    // 列表里的资产是响应式代理，仓储的 structuredClone 无法克隆 Proxy
    const result = await repo.put(toPlain(asset));
    // PutResult 的冲突分支不带 ok 字段，用 in 判别而不是真值判断
    if ('conflict' in result) return null;
    const index = assets.value.findIndex((a) => a.uuid === result.asset.uuid);
    if (index > -1) assets.value[index] = result.asset;
    else assets.value.unshift(result.asset);
    return result.asset;
  }

  return {
    assets,
    loaded,
    search,
    activeTypes,
    activeTags,
    favOnly,
    favorites,
    tagCounts,
    filteredAssets,
    toggleType,
    toggleTag,
    toggleFav,
    resetFilters,
    saveAsset,
  };
}
