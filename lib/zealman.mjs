// Zealman Control Panel 工作流能力推断、画幅比例映射与输出整理辅助函数。

export const ASPECT_RATIO_MAP = {
  "1:1": "1:1 (Square)",
  "2:3": "2:3 (Portrait Photo)",
  "3:2": "3:2 (Photo)",
  "3:4": "3:4 (Portrait Standard)",
  "4:3": "4:3 (Standard)",
  "9:16": "9:16 (Portrait Widescreen)",
  "16:9": "16:9 (Widescreen)",
  "21:9": "21:9 (Ultrawide)",
};

const VIDEO_OUTPUT_CLASSES = new Set([
  "ZealmanVideoOutput",
  "SaveVideo",
  "PreviewVideo",
  "SaveAnimatedMP4",
  "SaveWEBM",
  "VHS_VideoCombine",
]);

const IMAGE_OUTPUT_CLASSES = new Set([
  "SaveImage",
  "PreviewImage",
  "SaveAnimatedWEBP",
  "SaveAnimatedPNG",
  "Image_Save",
]);

const AUDIO_OUTPUT_CLASSES = new Set([
  "SaveAudio",
  "SaveAudioMP3",
  "SaveAudioOpus",
  "SaveAudioAdvanced",
  "PreviewAudio",
]);

export const MIME_BY_EXT = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  m4v: "video/mp4",
  mkv: "video/x-matroska",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  flac: "audio/flac",
  ogg: "audio/ogg",
  opus: "audio/opus",
  m4a: "audio/mp4",
};

const VIDEO_EXT = /\.(mp4|webm|mov|m4v|mkv)$/i;
const AUDIO_EXT = /\.(mp3|wav|flac|ogg|opus|m4a)$/i;
const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;

export function normalizeBaseUrl(raw) {
  const value = String(raw ?? "").trim().replace(/\/+$/, "");
  if (!value) {
    throw new Error("请先在模型服务里填写 Zealman 控制面板地址（6008 端口对应的工作台地址）");
  }
  if (!/^https?:\/\//i.test(value)) {
    throw new Error("Zealman 控制面板地址必须以 http:// 或 https:// 开头");
  }
  return value.replace(/\/api(?:\/v1)?$/i, "");
}

export function mapAspectRatio(rawRatio) {
  const key = String(rawRatio ?? "").trim();
  if (!key) return "";
  if (ASPECT_RATIO_MAP[key]) return ASPECT_RATIO_MAP[key];
  // 已经是 Zealman 完整选项（如 "16:9 (Widescreen)"）时直接透传。
  if (Object.values(ASPECT_RATIO_MAP).includes(key)) return key;
  return "";
}

/**
 * 根据 Zealman workflow_template 的节点类型与卡片名推断能力类型（video / image / audio / null）。
 */
export function inferWorkflowCapability(workflowId, workflowTemplate) {
  const id = String(workflowId ?? "");
  if (/连通测试|提示词/i.test(id)) return null;

  const classes = new Set();
  if (workflowTemplate && typeof workflowTemplate === "object") {
    if (Array.isArray(workflowTemplate.nodes)) {
      for (const node of workflowTemplate.nodes) {
        if (node && node.mode !== 2 && node.mode !== 4 && typeof node.type === "string") {
          classes.add(node.type);
        }
      }
    } else {
      for (const node of Object.values(workflowTemplate)) {
        if (node && typeof node === "object" && typeof node.class_type === "string") {
          classes.add(node.class_type);
        }
      }
    }
  }

  for (const ct of classes) {
    if (VIDEO_OUTPUT_CLASSES.has(ct)) return "video";
  }
  for (const ct of classes) {
    if (IMAGE_OUTPUT_CLASSES.has(ct)) return "image";
  }
  for (const ct of classes) {
    if (AUDIO_OUTPUT_CLASSES.has(ct)) return "audio";
  }

  // 兜底按 Zealman 卡片命名约定判断。
  if (/^API-[UGJMZ]/i.test(id) || /视频|对口型|补帧|超分|去字幕/i.test(id)) return "video";
  if (/^API-N/i.test(id) || /声音|音频|Music|克隆/i.test(id)) return "audio";
  if (/^API-[ABCDT]/i.test(id) || /生图|图像|三视图|4视图|写真|洗图|编辑/i.test(id)) return "image";
  return null;
}

export function formatDisplayName(workflowId) {
  return String(workflowId ?? "")
    .replace(/\.json$/i, "")
    .replace(/^API-/i, "")
    .trim();
}

export function resolveOutputUrl(origin, rawUrl) {
  const u = String(rawUrl ?? "").trim();
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u;
  return `${origin}${u.startsWith("/") ? u : `/${u}`}`;
}

export function collectZealmanOutputs(origin, results) {
  const out = { images: [], videos: [], audios: [] };
  if (!Array.isArray(results)) return out;

  for (const item of results) {
    if (!item || typeof item !== "object") continue;
    const url = resolveOutputUrl(origin, item.url);
    if (!url) continue;

    const name = String(item.filename || url.split("/").pop()?.split("?")[0] || "output");
    const ext = name.split(".").pop()?.toLowerCase() ?? "";
    const mimeType = MIME_BY_EXT[ext];
    const kindHint = String(item.type ?? "").toLowerCase();

    if (kindHint === "video" || VIDEO_EXT.test(name)) {
      out.videos.push({ kind: "video", url, name, mimeType: mimeType || "video/mp4" });
    } else if (kindHint === "audio" || AUDIO_EXT.test(name)) {
      out.audios.push({ kind: "audio", url, name, mimeType: mimeType || "audio/wav" });
    } else if (kindHint === "image" || IMAGE_EXT.test(name)) {
      out.images.push({ kind: "image", url, name, mimeType: mimeType || "image/png" });
    }
  }
  return out;
}

export function buildInputValues(request) {
  const inputValues = {};

  const prompt = String(request?.prompt ?? "").trim();
  if (prompt) inputValues.prompt = prompt;

  const rawRatio = request?.aspectRatio ?? request?.output?.aspectRatio ?? request?.size;
  const mappedRatio = mapAspectRatio(rawRatio);
  if (mappedRatio) {
    inputValues.aspect_ratio = mappedRatio;
    inputValues.aspect_ratio_2 = mappedRatio;
  }

  const rawDuration = request?.duration ?? request?.output?.duration ?? request?.seconds;
  const durationNum = Number(rawDuration);
  if (Number.isFinite(durationNum) && durationNum > 0) {
    inputValues.value = Math.round(durationNum);
    inputValues.seconds = Math.round(durationNum);
  }

  const seed = Number(request?.seed);
  if (Number.isFinite(seed) && seed >= 0) {
    inputValues.seed = Math.floor(seed);
  }

  return inputValues;
}
