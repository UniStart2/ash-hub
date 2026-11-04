# 第三方组件许可清单

本项目代码以 **Apache-2.0** 授权（见 [LICENSE](LICENSE)）。下列第三方组件各自保留其原始许可证，
仅作为依赖引入，不改变本项目的授权。

## 已引入

| 组件            | 版本    | 许可证               | 用途                     |
| --------------- | ------- | -------------------- | ------------------------ |
| vue             | 3.5.x   | MIT                  | 视图框架                 |
| lucide-vue-next | 1.x     | ISC                  | 图标                     |
| fflate          | 0.8.3   | MIT                  | 图集 / 音频 sidecar 打包 |
| maxrects-packer | 3.0.0   | MIT                  | 精灵表紧凑装箱           |
| @ffmpeg/ffmpeg  | 0.12.15 | MIT                  | ffmpeg 的 JS 包装层      |
| @ffmpeg/core    | 0.12.10 | **GPL-2.0-or-later** | 音视频转码（wasm）       |

MIT / ISC 与 Apache-2.0 兼容，无需额外声明文件。

## ffmpeg.wasm 的 GPL 处置（聚合边界）

**许可选择**：`@ffmpeg/core` 是 `GPL-2.0-or-later`，本项目按 **GPL-3.0** 履行其义务
（GPL-2.0-only 与 Apache-2.0 存在专利条款冲突，故不采用）。许可全文见
[LICENSES/GPL-3.0.txt](LICENSES/GPL-3.0.txt)。

**分发形态（聚合而非链接）**：

- core 以上游发布的独立 wasm 二进制形式在**运行时**加载，经 `@ffmpeg/ffmpeg` 公开 API 在
  独立 Web Worker 中调用；本项目模块图不包含、不链接 ffmpeg 的源码或目标码
- 构建产物证明：`dist/assets/ffmpeg-core-*.js`、`dist/assets/ffmpeg-core-*.wasm`、
  `dist/assets/worker-*.js` 均为**独立资源**，主 bundle（`dist/assets/index-*.js`）不含其代码
- 未修改上游源码；未启用任何打过补丁的构建

**对应源代码**：

| 内容             | 出处                                                                             |
| ---------------- | -------------------------------------------------------------------------------- |
| 组件源码与构建   | <https://github.com/ffmpegwasm/ffmpeg.wasm>（`@ffmpeg/core` 构建脚本）           |
| 可获取的二进制包 | `npm pack @ffmpeg/core@0.12.10`，或 <https://www.npmjs.com/package/@ffmpeg/core> |
| 实际取用的文件   | `node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js` 与 `ffmpeg-core.wasm`        |

**构建参数**：采用**单线程** core（`@ffmpeg/core`，非 `@ffmpeg/core-mt`）。
原因：GitHub Pages 无法下发自定义响应头，拿不到 `crossOriginIsolated`，多线程 core 不可用。

**使用者须知**：删除或替换 `@ffmpeg/core` 依赖即可完全移除 GPL 组件；
除音视频转码外的全部功能不依赖它（详见 `docs/specs/p3-asset-editor.md`「实施切片」）。

## 素材

`assets/` 下的原始素材包（Kenney 等）与其衍生资源的许可以各原站声明为准，不因进入本仓库而改变。
