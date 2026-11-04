# 开发流程规范

版本、分支、提交与提交前检查的统一约定。脚手架初始化时按本文落地配置。

## 版本：SemVer

`MAJOR.MINOR.PATCH`：不兼容变更 / 新功能 / 修复。1.0.0 之前 minor 可含不兼容变更。发布在 `main` 打 tag（`v0.1.0`）。

补充规矩：原型稿版本号（v22、V17 等）是历史文物，留在文件名，**不是**产品版本；功能分支不带版本号。产品版本唯一来源是 `package.json` + git tag。

## 分支模型：Git Flow

| 分支            | 用途                                    |
| --------------- | --------------------------------------- |
| `main`          | 发布，仅接受 `release/*` 与 hotfix 合并 |
| `develop`       | 日常集成                                |
| `feat/<scope>`  | 新功能，从 `develop` 切出，PR 合回      |
| `fix/<scope>`   | 修复，同上                              |
| `release/x.y.z` | 发布准备 → `main` + 回合 `develop`      |

功能分支的合并方式（按阶段）：

- **单人阶段（当前）**：功能分支本地合并进 `develop`（`git merge --no-ff`），随后 push `develop`；合并后删除功能分支。不强制 PR
- **团队协作阶段**：恢复 push 功能分支 + PR 评审流程，本文档届时同步修订

CI 部署挂在 `main`：合 `develop` 不触发线上变更；`main` 仅接受 `release/*` / hotfix 合入，**任何阶段禁止直推**。1.0 之前 release 仪式可简化为：develop 稳定后直开 `release/x.y.z` 打 tag。

## 提交：Conventional Commits

```
<type>(<scope>): <subject>

[body]

[BREAKING CHANGE: ...]
```

- type：`feat` `fix` `refactor` `docs` `style` `perf` `test` `build` `ci` `chore`
- scope：模块名（`search` `card` `tokens` `deps` …）
- subject：祈使句、小写开头、不加句号、≤72 字符
- 不兼容变更：`feat!:` 或 footer `BREAKING CHANGE:`

## Pre-commit 工具链

| Hook         | 工具        | 职责                                              |
| ------------ | ----------- | ------------------------------------------------- |
| `pre-commit` | lint-staged | 仅检查暂存文件                                    |
| `commit-msg` | commitlint  | 校验提交信息（`@commitlint/config-conventional`） |

lint-staged 规则：

- `*.{ts,vue,js}` → ESLint --fix + Prettier
- `*.{css,vue,html}` → Stylelint + Prettier

工具职责划分（同一规则不重复定义）：

| 工具      | 只管                                        |
| --------- | ------------------------------------------- |
| ESLint    | 代码质量（未用变量、危险写法、Vue/TS 规则） |
| Prettier  | 纯格式化（缩进、引号、换行）                |
| Stylelint | CSS 规范（选择器、属性书写）                |

约束：

- 本地与 CI 跑同一套命令，可复现
- `--no-verify` 仅限人工决策，不得默认绕过
- 依赖锁定用 pnpm，`pnpm-lock.yaml` 必须入库

## 合并要求

- `main` 禁止直推，仅经 `release/*` / hotfix 合入；`develop` 由功能分支合并后 push（单人阶段不强制 PR，见分支模型一节）
- AI 实质性参与的提交带 trailer：`AI-Assisted: true`
- 合并前回归测试；完成度以验收交付物计，不以生成量计

## 提交前检查

每次提交前必须完成，与 lint-staged 同一道关：

- [ ] **文档同步**：本次改动影响的文档（`README.md` / `AGENTS.md` / `docs/*`）已同步更新——过期的文档比没有文档危害更大
- [ ] 提交信息符合 Conventional Commits（commit-msg hook 会强制校验）

## 发布部署

push 到 `main` 由 `.github/workflows/deploy.yml` 自动构建并双路部署：

| 目标               | 地址形态                                  | 前提配置                                                                                                                                             |
| ------------------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub Pages       | `https://<user>.github.io/<repo>/`        | 仓库 Settings → Pages → Source 选 **GitHub Actions**                                                                                                 |
| Cloudflare Workers | `https://asset-hub.<account>.workers.dev` | 仓库 Secrets 配置 `CLOUDFLARE_API_TOKEN`（Workers 编辑权限）与 `CLOUDFLARE_ACCOUNT_ID`；Worker 由 `wrangler deploy` 自动创建，配置见 `wrangler.toml` |

实现要点：GitHub Pages 挂在子路径，构建时注入 `VITE_BASE=/<repo>/`；Cloudflare 在根路径，`base=/`。两份产物由 matrix 分别构建，不可复用。Cloudflare 侧采用 Workers Static Assets（平台现行方向），纯静态托管，无 Worker 脚本。

### 转码引擎的首次加载

音视频转码引擎（`ffmpeg-core.wasm`，约 32 MB）不在主 bundle 里，只在用户首次转码时按需下载：

- 面板进度条按字节实时上报，可提前点「现在预加载」选择合适时机
- 下载完成写入 **Cache Storage**（`ash-hub-ffmpeg-core@<core 版本>`）；同一浏览器再次访问直接命中，不再走网络。升级 core 版本时缓存名随之变化，不会读到旧 wasm
- 冷启动耗时取决于带宽（32 MB ≈ 1 Mbps 下约 4 分钟，10 Mbps 下约 30 秒）；产物与缓存同在浏览器侧，无服务端依赖
- 缓存写满或隐私模式导致 Cache API 不可用时自动退回纯网络路径，功能不受影响

Worker 名（`asset-hub`）与包名（`ash-hub`）**故意不一致**：前者是已上线的身份标识，改名等于新起一个 Worker、旧地址继续供旧内容。要改属于发布变更，需人工决策，不是「命名统一」的顺手活。
