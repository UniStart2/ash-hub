# 第三方组件许可清单

本项目代码以 **Apache-2.0** 授权（见 [LICENSE](LICENSE)）。下列第三方组件各自保留其原始许可证，
仅作为依赖引入，不改变本项目的授权。

## 已引入

| 组件            | 版本  | 许可证 | 用途           |
| --------------- | ----- | ------ | -------------- |
| vue             | 3.5.x | MIT    | 视图框架       |
| lucide-vue-next | 1.x   | ISC    | 图标           |
| fflate          | 0.8.3 | MIT    | 图集 zip 打包  |
| maxrects-packer | 3.0.0 | MIT    | 精灵表紧凑装箱 |

MIT / ISC 与 Apache-2.0 兼容，无需额外声明文件。

## 预留：GPL 组件（尚未引入）

P3.3 音视频转码计划使用 `@ffmpeg/ffmpeg` 0.12.15（MIT）+ `@ffmpeg/core` 0.12.10
（**GPL-2.0-or-later**）。引入时必须在本文补齐：

- GPL-3.0 全文与组件来源链接
- 采用 `or-later` 的许可选择说明（GPL-2.0-only 与 Apache-2.0 不兼容）
- 聚合边界说明：经 ffmpeg.wasm 公开 API 在运行时调用独立 wasm，不编入本项目模块图
- 构建参数：单线程 core（Pages 无 `crossOriginIsolated`，`core-mt` 不可用）

引入前不得在 README 或文档中声称已包含 ffmpeg。

## 素材

`assets/` 下的原始素材包（Kenney 等）与其衍生资源的许可以各原站声明为准，不因进入本仓库而改变。
