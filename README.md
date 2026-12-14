# beeftv-plugin-zealman

一个面向 **BeefTV** 的声明式协议插件（`beeftv.plugin/v3`），用于**免改造工作流节点**直接对接 **AutoDL.Art Zealman ComfyUI 控制面板**（Control Panel 3.0）的原生工作流 API（`POST /api/workflow/generate` + `GET /api/workflow/result`）。

## 为什么做这个插件？

Zealman 的 AutoDL 镜像（如 `MINIMAX-H3提速500高画质` 等）预置了 40+ 张开箱即用的 API 工作流卡片（`API-U08`、`API-U24-文武双修`、`API-U32`、`API-U30`、`API-A06-MOSS-Image` 等），但其底层工作流使用了自定义节点（如 `ZealmanVideoOutput`、`ZealmanH3PickReferenceMedia`），直接用 BeefTV 通用 ComfyUI 插件往往无法识别输出或参考图槽位。

本插件直接对接 Zealman 面板的语义化工作流 API，彻底绕开 ComfyUI 节点编号与自定义节点限制：

- **零工作流改动**：不修改 AutoDL 上任何 ComfyUI 工作流 JSON，原生调用面板里「API 生成」页的全部卡片。
- **语义化多模态参考**：自动把 BeefTV 画布连入的参考素材映射为 Zealman 语义键：
  - 最多 9 张参考图 → `ref_image_0` ~ `ref_image_8`（直接传 `data:*;base64`，无需额外配置对象存储 S3/COS/R2）
  - 参考视频 → `ref_video_0`
  - 最多 3 段参考音频 → `ref_audio_0` ~ `ref_audio_2`
- **画幅比例 & 时长自动联动**：自动将 BeefTV 的 `1:1`、`16:9`、`9:16`、`4:3`、`3:4`、`3:2`、`2:3`、`21:9` 映射为 Zealman `ResolutionSelector` 选项（并同步写入 `aspect_ratio` 与 `aspect_ratio_2`，适配 U08 等双采工作流），彻底避免 1:1 图片被拉伸成 16:9；同时映射 `value` 与 `seconds` 控制时长。
- **视频 + 图像双协议**：内置 `custom-zealman-video` 与 `custom-zealman-image` 两个接口。

## 快速开始

### 1. 获取你的 Zealman 控制面板地址

在 AutoDL.Art 启动 Zealman 实例并打开控制面板，复制首页第一行 **「工作台/插件地址」**（注意是 **控制面板 6008 端口地址**，不是 ComfyUI 6006 地址），例如：

```text
https://<your-instance>.seetacloud.com:8443
```

### 2. 生成绑定你实例地址的插件清单

克隆仓库后运行构建脚本（支持 `bun` 或 `node`，零第三方依赖）：

```bash
git clone https://github.com/huasun47/beeftv-plugin-zealman.git
cd beeftv-plugin-zealman

# 将下面的地址替换为你自己的 Zealman 控制面板地址
bun run build -- https://your-zealman-panel.example.com:8443
# 或使用 Node.js:
# node scripts/build-plugin.mjs https://your-zealman-panel.example.com:8443
```

脚本会在 `dist/` 目录（已加入 `.gitignore`，不会意外提交你的私人实例地址）生成：

- `dist/custom-zealman-panel.manifest.json` — 可直接安装到 BeefTV 的 `beeftv.plugin/v3` 协议清单
- `dist/channel.json` — 推荐的 BeefTV 渠道与 11 个常用工作流配置参考

### 3. 安装到 BeefTV 并配置渠道

#### 方式 A：通过 BeefTV MCP / 内置创作助手一键安装（推荐）

将 `dist/custom-zealman-panel.manifest.json` 交给 BeefTV 内置创作助手或外部 MCP Agent（如 Antigravity / Claude Code / Codex），依次调用：

1. `plugin.protocol.validate` & `plugin.protocol.try`（离线校验）
2. `plugin.protocol.install`（热安装，立即生效）
3. `workspace.channel.upsert`（参考 `dist/channel.json` 写入渠道与 `modelProfiles`）

#### 方式 B：在 BeefTV 桌面端手动添加渠道

安装好插件后，打开 BeefTV **「设置 → 模型服务 → 添加模型服务」**：

- **服务地址**：填你的 Zealman 控制面板地址（`https://...:8443`）
- **API Key**：任意填写占位符（如 `zealman`，面板默认免鉴权）
- **添加模型**：模型 ID 填 Zealman 面板「API 生成」页里对应的卡片名（不含 `.json` 后缀），协议按类型选择 **`custom-zealman-video`** 或 **`custom-zealman-image`**。

## 推荐预置模型清单（见 `channel.example.json`）

| 模型 ID（`workflow_id`） | 能力 | 协议 | 说明 |
| :--- | :--- | :--- | :--- |
| `API-U08` | 视频 | `custom-zealman-video` | 极速高清双采（1 采 0.4MP → 2 采 1.0MP，实测 1:1 输出 `1024×1024` 含立体声） |
| `API-U24-文武双修` | 视频 | `custom-zealman-video` | 文武双修双采多参考生视频 |
| `API-U32` | 视频 | `custom-zealman-video` | 1080P 高动态不糊（BUNNY-SelfLift） |
| `API-U30` | 视频 | `custom-zealman-video` | Singularity 超双采放大 |
| `API-U06-9图3音频-V5` | 视频 | `custom-zealman-video` | 9 图 + 3 音频全能参考 |
| `API-U17-9图1视频3音频V1-api` | 视频 | `custom-zealman-video` | 9 图 + 1 视频 + 3 音频参考 |
| `API-U11-Minimax-图片音频对口型API` | 视频 | `custom-zealman-video` | 图片 + 音频对口型 |
| `API-M20-RelayVSR视频高速超分2x` | 视频 | `custom-zealman-video` | 视频高速超分 2× |
| `API-A06-MOSS-Image-文生图极速版` | 图像 | `custom-zealman-image` | MOSS-Image 极速文生图 |
| `API-A02-H3-Image真人三视图` | 图像 | `custom-zealman-image` | H3 真人角色三视图 |
| `API-B20-Qwen-Image-2.1-Turbo高速编辑版` | 图像 | `custom-zealman-image` | Qwen-Image 2.1 高速改图 |

> 你可以访问 `<你的面板地址>/api/workflow/list` 查看当前镜像内置的全部 API 工作流卡片 ID，自由增减。

## 常见问题

1. **AutoDL 关机重启后换了新地址怎么办？**
   Zealman 面板的 `/api/workflow/result` 返回的是相对路径（`/output/...`），因此插件清单中需要拼接你的面板域名。如果实例重建或域名变化，重新执行一次 `bun run build -- <新地址>` 并递增 `version` 热更新安装即可。
2. **连续跑多个大模型工作流报 OOM 怎么办？**
   Zealman 面板提供显存清理接口 `POST /api/comfy/proxy/free`（Body: `{"unload_models":true,"free_memory":true}`），切换不同重型工作流前可先在面板点一次清理显存。
3. **安全提醒**
   请务必在 AutoDL 控制台配置 **「服务访问 IP 白名单」**，且**不要**将包含你真实实例域名的 `dist/` 文件提交到公开仓库。

## License

[MIT](./LICENSE)
