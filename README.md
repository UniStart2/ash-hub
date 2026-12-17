# ASSET//HUB

免费游戏素材导航控制台 —— 赛博朋克风格的静态站点聚合工具。

纯前端、无后端的静态站点。产品形态与设计系统源自单文件原型 `prototype/base.html`（v22），当前已由 Vite + Vue 3 全量迁移实现（`src/`），push 到 `main` 自动双路部署。

**线上演示**：[GitHub Pages](https://unistart2.github.io/ash-hub/) · [Cloudflare Workers](https://ash-hub.unistart.workers.dev)（push 到 `main` 自动部署，见 [docs/development.md](docs/development.md#发布部署)）

## 功能

- 素材发现：43 个免费游戏素材站点目录，类型 / 许可 / 注册要求三维标注
- 搜索与筛选：空格分词 AND 匹配，命中按名称 > 标签 > 描述评分排序，关键词高亮
- 命令面板：`Ctrl/Cmd + K`，视图切换、随机站点、筛选预设
- 自定义排序：拖拽卡片，localStorage 持久化
- 状态分享：搜索 / 筛选 / 收藏同步 URL hash
- 资产库（mock 数据）：多模态素材（图/音/视/3D）统一列表，类型/标签/收藏筛选，版本溯源与来源字段就绪
- 资产预览：点击卡片打开浮层，图/音/视真实渲染，版本链切换（`↑` `↓`），来源/许可/参数只读展示；深链 `#view=library&asset=…&ver=…` 可分享
- 快捷键：`/` 搜索、`S` 收藏、`R` 随机、`G`/`L` 视图（发现域）、`E` 编辑（素材库预览内）、`Ctrl/Cmd+K` 命令、`?` 帮助

## 快速开始

```bash
pnpm install
pnpm dev        # 开发
pnpm build      # 产物在 dist/
pnpm test       # vitest
```

原始单文件原型在 `prototype/base.html`，直接用浏览器打开即可查看。

## 文档

| 文档                                           | 内容                                   |
| ---------------------------------------------- | -------------------------------------- |
| [docs/architecture.md](docs/architecture.md)   | 架构边界（分层 / 依赖方向 / 命名空间） |
| [docs/design-tokens.md](docs/design-tokens.md) | 设计系统基准（色板 / 字体 / 视觉特征） |
| [docs/development.md](docs/development.md)     | 开发流程（版本 / 分支 / 提交 / hooks） |
| [AGENTS.md](AGENTS.md)                         | AI 协作约束与验证清单                  |

## 目录

```
src/        # 当前实现（Vite + Vue 3 + TS + Tailwind v4）
prototype/  # 原始单文件原型：功能规格 + design token 基准
assets/     # 原始素材包（未进版本控制）
docs/       # 专项文档
```

## License

代码以 [Apache-2.0](LICENSE) 授权，版权与第三方组件说明见 [NOTICE](NOTICE)。

**内置 `ffmpeg.wasm` 组件**：音视频转码使用 `@ffmpeg/core` 0.12.10（GPL-2.0-or-later，本项目按
GPL-3.0 履行），以独立 wasm 在运行时加载、不编入本项目 bundle。许可全文、对应源代码出处与构建参数
见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)；移除该依赖即可完全去掉 GPL 组件，其余功能不受影响。

素材站点目录仅作导航索引，各站点素材许可以其原始站点声明为准。
