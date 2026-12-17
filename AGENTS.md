# AGENTS.md — AI 协作约束

面向 AI 编码助手的行为约定。工程流程见 [docs/development.md](docs/development.md)，设计细节见 [docs/design-tokens.md](docs/design-tokens.md)，本文不重复。

## 1. 项目现状

ASSET//HUB：面向独立游戏开发者的**游戏素材一体化管理平台**（发现 → 获取 → 管理 → 加工）。定位与路线图见 [docs/product.md](docs/product.md)，纯前端、本地优先、状态存 localStorage。

- `prototype/base.html`（v22）：发现域原始原型，功能规格 / UI/UX / design token 的最高基准
- `prototype/asset-hub-v17.html`：资产工作台交互原型（mock 数据），**只作资产域信息架构与交互的参考基准**，design token 仍以 v22 为准
- 当前实现：`src/`（Vite + Vue 3 `<script setup>` + TypeScript + Tailwind v4 + pnpm）
  - 发现模块：`src/modules/discover/`（站点导航，已完成原型全量迁移）
  - 资产库模块：`src/modules/library/`（P1 骨架：数据模型 + mock + 列表，按 docs/specs/p1-platform-skeleton.md 实现）
- 素材原始包在 `assets/`（已从版本控制移除，见 `.gitignore`），尚未接入

## 2. base.html 是最高基准

它同时是功能规格、UI/UX 基准与 design token 来源。**拆分与迭代不得违背：**

- 组件化重写须像素级保留视觉与交互；改设计单独提交并说明理由
- 迁移顺序：先抽 tokens → 再抽组件 → 最后接状态（composables，不引入全局状态库）
- localStorage 键名冻结（前缀 = 项目名 `ash-hub_`）：发现域 `ash-hub_favs` / `ash-hub_recent` / `ash-hub_custom_order`；资产域 `ash-hub_assets_*`（P1：`ash-hub_assets_favs`）。两域键零交叉；旧前缀 `ah_*` 由 `src/lib/storage.ts` 只读迁移，键名字面量禁止散落在组件里
- URL hash 参数冻结：发现域 `q` / `fav` / `types` / `licenses` / `registers`；应用级 `view`（`sites` 缺省 / `library`）；资产域 `asset`（预览资产 uuid）/ `ver`（预览版本 tag）。**唯一写者** `src/lib/hash.ts` 的 `patchHash`
- 站点数据结构冻结：`{ name, url, desc, types, license, register, tags, featured?, addedAt? }`（运行时派生 `isNew`）
- 资产数据结构见 `src/modules/library/types.ts`（`Asset` / `AssetVersion` / `AssetSource`，UUIDv7）
- 快捷键表冻结：应用级 `/` `S` `R` `Ctrl/Cmd+K` `?` `Esc`；模块私有 `G` `L`（发现域视图切换）、`E`（素材库预览内编辑）。**单一实现**：`src/composables/commands.ts` 一张命令表（键位 + 作用域 + 可用性 + 动作），键盘与命令面板共用；跨模块语义相同的键复用同一 id 与键位，实现由模块经 `CommandContext` 注入。新增按键 = 在表里加一行，禁止组件各自 `addEventListener`。模块内作用域键另计：预览浮层内 `↑` `↓`（版本，与竖直版本链同向）与 `Space`（音视频播放），不进全局表
- **命名空间登记表以 [docs/architecture.md §3](docs/architecture.md) 为唯一记录**（localStorage 前缀 / hash 参数 / z-index 层 / token）；本文件只冻结既有值，新增项先登记再实现

## 3. 文档职责

| 文档                    | 只写什么                                       |
| ----------------------- | ---------------------------------------------- |
| `README.md`             | 项目门面：简介、功能、快速开始、导航           |
| `AGENTS.md`             | AI 行为约束与验证清单                          |
| `docs/architecture.md`  | 统一与自治边界：分层、依赖方向、命名空间登记表 |
| `docs/design-tokens.md` | 设计系统参考                                   |
| `docs/development.md`   | 版本 / 分支 / 提交 / hooks / 部署规范          |
| `docs/product.md`       | 产品定位、业务域、特色、路线图                 |
| `docs/specs/*.md`       | 单期功能规格（评审通过后实施）                 |

单一职责、见名知意、≤230 行；超限先拆分再写。内容更新同步改对应文档，不跨文档复制段落。

## 4. LLM 使用原则

LLM 是降低重复劳动的工具，不是自动打字机：

1. **一次生成，长期复用**：tokens、schema、骨架生成后入库维护，不重复生成
2. **生成即评审**：AI 产出按正式代码标准走评审与验证，不搞"先跑起来再说"
3. **不制造噪音**：不写复述代码的注释、不预建未使用的抽象（Rule of Three）
4. **可核验**：引用、API、命令参数必须真实可验证；不确定的标注「未核验」
5. **最小变更**：只做被要求的事，不顺手加功能、重构无关代码

## 5. 协作边界（导师-学生模式）

人类开发者（学生）与 AI（导师/架构师）的分工，**默认状态**：

| 职责                                     | 归属                                      |
| ---------------------------------------- | ----------------------------------------- |
| 功能设计、代码编写                       | 人类动手，AI 给方案与指引                 |
| 验证（build / test / lint / 浏览器点验） | **人类执行并汇报结果**                    |
| 提交入库                                 | 人类执行（AI 可建议提交信息，不自动提交） |
| 代码评审、根因分析、知识讲解             | AI                                        |
| 远程仓库操作                             | 禁止 AI 执行                              |

AI **不主动**执行验证命令或浏览器自动化；人类汇报报错/异常后，AI 做分析与指导。人类明确说「你来验」时例外。

## 6. 验证清单

改动后至少验证：

- [ ] 视觉对照 `prototype/base.html`：色板、间距、动画、许可配色一致
- [ ] 快捷键全部可用
- [ ] localStorage 旧数据可读取
- [ ] hash 分享链接可还原状态
- [ ] 搜索行为不变：空格分词 AND 语义、命中评分排序（名称 > 标签 > 描述）、关键词高亮
