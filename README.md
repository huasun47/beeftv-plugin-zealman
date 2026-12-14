# beeftv-plugin-zealman

把 **AutoDL.Art Zealman ComfyUI 控制面板**（Control Panel 3.0）作为**原生独立服务商**接进 **BeefTV**：

- 安装后，在 BeefTV **「连接你的模型服务」** 服务商列表里直接出现 **`Zealman 面板`**（与 `Google Colab`、`ComfyUI` 并列）。
- 填入你的 Zealman 控制面板地址（6008 端口），点 **「拉取模型」** 即可自动同步面板「API 生成」页里全部已保存的工作流卡片（`API-U08`、`API-U24-文武双修`、`API-U32`、`API-U30`、`API-A06-MOSS-Image` 等）。
- **免改 ComfyUI 工作流节点**：直接对接 Zealman 语义化工作流 API（`/api/workflow/generate` & `/api/workflow/result`），原生兼容 `ZealmanVideoOutput` 与 `ZealmanH3PickReferenceMedia`。
- **动态绑定域名**：每次生成与回传产物 URL 都实时读取你在 BeefTV 模型服务里填写的地址，AutoDL 关机重启换域名后只需在「编辑」里改一下地址即可继续用，无需重装插件。

## 核心能力

- **全能力覆盖**：自动识别工作流产出类型，同步 **视频**（`U08` / `U24` / `U32` / `U30` / `U06` / `U17` / `U11` / `M20` 等）、**图像**（`A06` / `A02` / `B20` 等）与 **音频**（`N2` 等）卡片。
- **语义化多模态参考**：
  - 最多 9 张参考图 → `ref_image_0` ~ `ref_image_8`（≤ 18MB 自动 base64 直传，超大文件自动走 `/api/comfy/upload/file` 上传，无需配置对象存储 S3/COS/R2）
  - 参考视频 → `ref_video_0`
  - 最多 3 段参考音频 → `ref_audio_0` ~ `ref_audio_2`
- **画幅比例 & 时长自动联动**：自动将 BeefTV 的 `1:1`、`16:9`、`9:16`、`4:3`、`3:4`、`3:2`、`2:3`、`21:9` 映射为 Zealman `ResolutionSelector` 选项（并同步写入 `aspect_ratio` 与 `aspect_ratio_2`，适配 U08 等双采工作流），同时映射 `value` 与 `seconds`。

## 安装与使用

### 1. 在 BeefTV 安装插件

通过 BeefTV 插件市场 / MCP 助手直接从 GitHub 安装：

```text
github:huasun47/beeftv-plugin-zealman
```

### 2. 添加「Zealman 面板」模型服务

1. 打开 BeefTV **「设置 → 模型服务 → 添加模型服务」**。
2. 在「选择服务商」列表底部选择 **`Zealman 面板`**。
3. **服务地址**填入你的 AutoDL Zealman 控制面板首页第一行 **「工作台/插件地址」**（6008 端口对应的 `https://...:8443` 地址），无需填 API Key。
4. 点击 **「拉取模型」**，勾选要用的工作流卡片（推荐勾选 `U08`、`U24-文武双修`、`U32`、`U30`），点 **保存** 即可在画布里直接调用。

## 本地开发与测试

```bash
bun test
```

## 安全与使用提示

- 请在 AutoDL 控制台配置 **「服务访问 IP 白名单」** 保护你的云端实例。
- 连续切换多个重型 H3 工作流时如遇显存不足，可在 Zealman 面板点一次清理显存（`POST /api/comfy/proxy/free`）。

## License

[MIT](./LICENSE)
