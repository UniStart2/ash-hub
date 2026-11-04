# P3 规格：素材备料台（编辑器）

状态：P3 全部三个切片已落地（2026-11-04）。依据 [product.md](../product.md) 差异化纪律、`prototype/asset-hub-v17.html`（编辑器原型）与已核验的第三方组件库制定。

## 目标

把「加工」域做成可用的**备料台**：本地导入素材 → 图像裁切/变换、音视频裁剪与转码、游戏向导出（精灵表 / tileset）→ 产物落盘并被版本链记录、可校验。

## 依赖准则（先定原则，再谈功能）

| 层级       | 内容                                                                | 做法                             |
| ---------- | ------------------------------------------------------------------- | -------------------------------- |
| 商品化能力 | zip、装箱算法、编解码、容器封装                                     | **用成熟库**，不自己造           |
| 差异化薄层 | 精灵表/tileset schema、循环点语义、版本链集成、校验协议、cyber 交互 | 自研（护城河）                   |
| 边界代码   | WAV 头、裁切矩形等数十行稳定逻辑                                    | 自研或用库皆可，看体积，不设教条 |

## 第三方组件（已核验 npm，2026-11）

| 用途          | 包                                | 版本              | 许可证                     | 体积                                 | 结论                       |
| ------------- | --------------------------------- | ----------------- | -------------------------- | ------------------------------------ | -------------------------- |
| 视频/音频转码 | `@ffmpeg/ffmpeg` + `@ffmpeg/core` | 0.12.15 / 0.12.10 | MIT / **GPL-2.0-or-later** | 72 KB / 64.7 MB 解包（wasm 32.2 MB） | **已引入**，单线程 core    |
| zip 打包      | `fflate`                          | 0.8.3             | MIT                        | 797 KB                               | 采用（比 jszip 小且纯 TS） |
| 精灵表装箱    | `maxrects-packer`                 | 3.0.0             | MIT                        | 392 KB                               | 采用                       |
| WAV 编码      | `audiobuffer-to-wav`              | 1.0.0             | MIT                        | 小                                   | 采用（替代自写 RIFF）      |

许可证处置（GPL 组件）：

- 我们择 **GPL-3.0**（`or-later` 才允许；GPL-2.0-**only** 与 Apache-2.0 不兼容）
- 定位为**聚合**而非链接：经 ffmpeg.wasm 公开 API 在运行时调用独立 wasm，不编入我们的模块图
- 仓库根 `THIRD-PARTY-NOTICES.md` 收录 GPL-3.0 全文与组件来源、构建参数；README 标明「本项目代码 X 许可，内置 ffmpeg.wasm 为 GPL-3.0 组件」
- 本项目主许可：**Apache-2.0**（与 GPL-3.0 兼容，含显式专利授权）；不采用 GPL-2.0-only

部署约束：GitHub Pages 不支持自定义响应头 → 拿不到 `crossOriginIsolated` → **只能单线程 core**，`core-mt` 排除。wasm 首次使用时动态加载并缓存。

## 差异化三问（含技术代价）

| 候选                        | 桌面做不到                 | 游戏垂直独有               | 结论                               |
| --------------------------- | -------------------------- | -------------------------- | ---------------------------------- |
| 多轨时间线混音              | 否（DAW 完胜）             | 否                         | **砍**，V17 一千行时间线交互不复用 |
| 3D 编辑                     | 否                         | 否                         | 不做                               |
| 图像裁切/旋转/翻转/基础滤镜 | 否                         | 弱                         | 保留，独有价值是**产物进版本链**   |
| 音视频裁剪 + 转码           | 否                         | 部分（循环点、精灵表参数） | 保留，用 ffmpeg.wasm 兜底格式      |
| 精灵表 + JSON / tileset     | 否（TexturePacker 需另购） | **是**                     | 保留 = P3 核心差异化（V17 零实现） |
| 批量导出                    | 否                         | 否                         | 最小形态：多选依次导出             |

## 非目标

- 多轨混音、音频效果链、图层系统、非破坏性编辑历史（每次应用 = 新版本）
- 3D 编辑
- 账号、云同步、协作
- 目录绑定与句柄持久化（P4 L1；P3 只做单文件选择与导出）

## 文件来源（P3 试装，会话内）

编辑必须有稳定可读的源，否则 canvas 被跨域污染、`toBlob` 直接抛错（V17 踩过）。

- 主通道：`showOpenFilePicker()` / 拖拽文件到编辑器
- 降级：`<input type="file">`（Safari/Firefox）
- **不持久化源文件**：会话内 `File` 对象即可，关闭页面即失效；持久化句柄属 P4

## 产物、落盘与校验

产物 = 同 Asset 的新 `AssetVersion`，不新增实体。落盘通道决定可校验性：

| 通道                               | 用户侧       | 版本链记录                                                        |
| ---------------------------------- | ------------ | ----------------------------------------------------------------- |
| `showSaveFilePicker()`（Chromium） | 自选路径保存 | 句柄 + 文件名 + `size` + `sha256` → **可自动校验**                |
| `<a download>`（降级）             | 落到下载目录 | 文件名 + `size` + `sha256` + 建议路径（**提示性，不可程序读取**） |

```ts
// AssetVersion 扩展：定位与校验基准
locator:
  | { kind: 'handle'; id: string }   // IDB 中的 FileSystemFileHandle（P4 持久化，P3 会话内可用）
  | { kind: 'file'; name: string; suggestedPath?: string } // 仅提示，浏览器无法按路径读取
  | { kind: 'url'; url: string };    // mock 外链
integrity: { size: number; sha256: string };

// 条目状态（派生，不落库）
type VersionStatus = 'valid' | 'missing' | 'unknown';
```

校验分三级，代价递增：

1. `handle.getFile()` → 存在性（自动，成功即 `valid`）
2. `size` 比对 → 内容基本一致（便宜）
3. `sha256` 深校验 → 用户点「深度校验」时才跑（大文件慢）

无句柄的 `file` 形态只能 `unknown`：UI 文案「已导出为 `xxx.png`，应用不追踪其位置」+「重新选择文件以校验」按钮（选中后比对 `size`/哈希，命中则升为 `valid`）。校验为惰性触发（打开预览时 + 手动「校验全部」），不后台轮询。

## 图像加工

- 裁切：自由比例 + 1:1 / 16:9 / 1:2 / 2:1
- 旋转 90° 步进、水平/垂直翻转
- 缩放：最近邻（像素风必需）/ 双线性
- 滤镜：仅 `brightness` / `contrast` / `saturate` 三滑条（`ctx.filter`），不做滤镜堆栈
- 输出：PNG / JPEG / WebP + 质量滑条
- 路径：`createImageBitmap` → `OffscreenCanvas` → `convertToBlob`

## 音频与视频

- 音频：单轨区间裁剪、音量、淡入淡出；**循环点**写入 sidecar JSON（`loopStart/loopEnd`）
- 输出：WAV（`audiobuffer-to-wav`）/ MP3、OGG、M4A（ffmpeg.wasm）
- 视频：区间裁剪 + 转码（MP4/WebM），封面帧导出
- 每次导出前展示 `ffmpeg` 首次加载提示（~30 MB wasm，仅在需要转码时加载）

## 游戏向导出

- **精灵表**：多选图像 → 网格或 maxrects 装箱 → 单张 PNG + JSON（TexturePacker 兼容子集）
- **tileset**：单图按 tile 边长切分 → PNG + Tiled/LDtk JSON
- 多文件（PNG + JSON + sidecar）打包用 `fflate` 生成 zip

### 精灵表 JSON：最小子集的确切含义

「最小子集」不是「以后再说」，而是**现在就画死白名单**：

```json
{
  "format": "ash-hub-spritesheet@1",
  "frames": {
    "<name>": {
      "frame": { "x": 0, "y": 0, "w": 64, "h": 64 },
      "rotated": false,
      "trimmed": false,
      "spriteSourceSize": { "x": 0, "y": 0, "w": 64, "h": 64 },
      "sourceSize": { "w": 64, "h": 64 }
    }
  },
  "meta": {
    "app": "ash-hub",
    "image": "atlas.png",
    "format": "RGBA8888",
    "size": { "w": 256, "h": 256 },
    "scale": "1"
  }
}
```

- 采用 **JSON Hash** 布局（`frames` 为对象而非数组）：Phaser / PixiJS / 自写加载器都能直接吃
- **不进 v1 的字段**：`animations`、`multipack`（多图集）、`polygon`（自由形状裁切）、`extrude`/`padding`、`pivot`、九宫格。写进 v1 = 每个字段都要有测试与文档，收益为零
- **扩展规则**：新增字段只能追加（append-only），加载器忽略未知字段；破坏性变更才升 `@2`，且必须同时保留 `@1` 读取路径

留口的成本是一条版本号，动手的成本是每个字段的测试——所以现在只留口。

## 导出命名

`{文件名称}_{版本tag}_{timestamp}.{ext}` → `灌灌_v2.0_20261104-205130.png`

- timestamp 格式 `YYYYMMDD-HHmmss`：文件系统安全（无冒号），文件名排序即时间排序
- 名称清洗：去除路径分隔符与控制字符，截断 120 字符
- 批量导出同秒冲突追加 `-2`、`-3`（有 timestamp 后冲突罕见，仅作兜底）

## 模型变更（P3.1，已落地）

`AssetVersion.url` **删除**，统一为 `locator`（三种形态）并新增 `integrity`：

```ts
locator: { kind: 'handle'; id } | { kind: 'file'; name; suggestedPath? } | { kind: 'url'; url };
integrity?: { size: number; sha256?: string };
```

- 无兼容层：mock 8 条数据、`PreviewOverlay`、`usePreview` 测试全部同步（已完成）
- 取值收口为 `preview/media.ts` 的 `mediaUrl(version)`：句柄与文件名形态返回 `null`，UI 走不可用态而非破图
- 不可用态区分两种文案：有 `url` → 「资源无法加载，可直接访问源地址」；无 `url` → 「本地产物尚无可用地址」

## 实施切片

P3 一次性做完是巨型分支，按依赖顺序切三片，各自独立验收：

| 切片                 | 内容                                                                      | 依赖                 | 状态   |
| -------------------- | ------------------------------------------------------------------------- | -------------------- | ------ |
| **P3.1 地基**        | `locator`/`integrity` 模型、本地导入、落盘通道、三级校验、版本条目状态 UI | 无（模型变更已完成） | 已落地 |
| **P3.2 图像**        | 裁切/旋转/翻转/缩放/滤镜 → PNG/JPEG/WebP                                  | P3.1                 | 已落地 |
| **P3.3a 游戏向导出** | 精灵表（网格/紧凑装箱）、tileset 切分、PNG+JSON 打包 zip                  | P3.1、P3.2           | 已落地 |
| **P3.3b 音视频**     | ffmpeg 懒加载、音频裁剪与循环点、视频区间转码、封面帧                     | P3.3a                | 未开始 |

理由：P3.1 承载全部风险（句柄、跨域、校验语义），先单独跑通，后续编辑能力才可靠。

## 结构

```
src/modules/library/editor/
  EditorOverlay.vue      # 编辑器壳：源导入 + 侧栏参数 + 导出并记入版本
  ImageStage.vue         # 朝向画布 + 可拖动/缩放的裁切框
  useImageEditor.ts      # 编辑态（不与 hash 同步：编辑中不适合分享）
  geometry.ts            # 几何与参数纯函数：朝向尺寸 / 裁切夹取 / 输出尺寸 / 滤镜串 / 备注
  exportImage.ts         # 渲染管线：朝向 → 裁切+缩放+滤镜（单次 drawImage）→ 编码
  GameExportDialog.vue   # 游戏向导出：精灵表 / 瓦片集 → PNG + JSON 打包
  atlas.ts               # 装箱 + @1 精灵表 JSON（纯函数，含 maxrects 装箱）
  atlasRender.ts         # 图集绘制与编码（关闭平滑，像素不重采样）
  tileset.ts             # 瓦片切分 + @1 tileset JSON（纯函数）
  package.ts             # fflate 打包 zip（同名条目直接报错）
  MediaToolDialog.vue    # 音视频处理外壳：源载入 + 落盘 + 写版本
  AudioTrimPanel.vue     # 波形 + 区间 + 音量/淡入淡出 + 循环点 + 格式
  VideoTrimPanel.vue     # 视频预览 + 区间 + 转码 + 封面帧
  WaveformStrip.vue      # 峰值波形与可拖拽区间端点
  audio.ts / video.ts    # ffmpeg argv 与区间夹取（纯函数）
  ffmpeg.ts              # 懒加载单例 + 转码执行（独立 wasm，不进 bundle）
  source.ts              # 本地文件导入：picker / 拖拽 / input 降级
  save.ts                # 落盘通道：showSaveFilePicker / download 降级 + 句柄记录
  handles.ts             # 会话内句柄登记 + 产物预览地址（刷新即失效）
  verify.ts              # 三级校验（句柄 / size / sha256）
  naming.ts              # 导出命名 / 扩展名推导 / 版本 tag 步进 / 同名去重
```

坐标系约定：**先旋转翻转，再裁切**。`geometry.ts` 与 `exportImage.ts` 必须同序，否则预览与产物错位。
翻转语义取「镜像当前显示」（平移·翻转·旋转），与所见一致。

## 验收标准

- [x] `pnpm build` / ESLint / Vitest 全绿（111 项）；几何、命名、媒体解析、校验有单测。PNG 签名与精灵表 schema 的单测随 P3.3 补
- [x] 裁切 1:1 / 16:9 → 导出 PNG / JPEG，像素尺寸与预期一致（2400×2400、1793×1009 实测）；源先 `fetch` 成 Blob，canvas 不被污染
- [x] 保存到自选路径后：预览自动 `valid`（真实 picker 人工实测一次，状态判定用桩句柄验证）；`missing` 分支未实测
- [ ] 走下载降级的条目显示 `unknown` 与「不追踪位置」文案，重新选择文件后可比对升级
- [x] 视频转码可用（单线程 core，首次转码前显示 31 MB 提示）；构建产物中 wasm 为独立资源，无 `crossOriginIsolated` 依赖
- [x] 精灵表：3 张异尺寸图 → 单张 PNG + JSON（zip），帧坐标经像素取色反查与真实落点一致；瓦片集 JSON 的列/行/坐标与图片尺寸吻合
- [x] 第三方许可：`THIRD-PARTY-NOTICES.md` 登记全部依赖，GPL-3.0 全文在 `LICENSES/GPL-3.0.txt`，含对应源代码与单线程构建参数
- [ ] 评审确认无多轨、无 3D 编辑、无图层系统混入

## 已决议项（第二轮）

1. 依赖原则：商品化用库、差异化自研；不以「零依赖」为目标
2. 视频转码采用 `ffmpeg.wasm`，走 GPL-3.0 聚合边界，项目主许可 Apache-2.0
3. 落盘 `showSaveFilePicker` 为主、`<a download>` 降级；版本链记录文件名/路径仅作提示，**校验依据是句柄与 size/sha256**
4. 本地导入（会话内）纳入 P3，不持久化句柄
5. 校验惰性触发，状态三值 `valid / missing / unknown`
6. 精灵表 JSON 采用白名单式最小子集（JSON Hash），扩展只能 append-only 或升 `@2`
7. 导出命名 `{名称}_{tag}_{YYYYMMDD-HHmmss}.{ext}`
8. P3 切三片交付：P3.1 地基 / P3.2 图像 / P3.3 音视频与游戏向导出
9. `AssetVersion.url` → `locator` 破坏性变更已完成，无兼容层
