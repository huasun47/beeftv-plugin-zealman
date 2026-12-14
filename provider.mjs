// BeefTV 的 Zealman 面板 Provider 插件：
// 直接对接 AutoDL Zealman ComfyUI 控制面板的 /api/workflow/* 接口，
// 在 BeefTV「连接你的模型服务」里作为独立服务商出现，点击「拉取模型」自动同步全部 API 工作流卡片。

import {
  buildInputValues,
  collectZealmanOutputs,
  formatDisplayName,
  inferWorkflowCapability,
  normalizeBaseUrl,
} from "./lib/zealman.mjs";

const MAX_INLINE_BASE64_BYTES = 18 * 1024 * 1024;

const EXTENSIONS = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/flac": "flac",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
};

function baseUrl(ctx) {
  return normalizeBaseUrl(ctx?.config?.baseUrl);
}

async function panelFetch(ctx, path, init = {}) {
  const url = `${baseUrl(ctx)}${path}`;
  let response;
  try {
    response = await fetch(url, { cache: "no-store", ...init, signal: ctx?.signal });
  } catch (error) {
    if (ctx?.signal?.aborted) throw error;
    throw new Error("连不上 Zealman 控制面板。请确认 AutoDL 实例已开机、面板地址填的是 6008 工作台地址，且已配置 IP 白名单。");
  }
  return response;
}

async function panelJSON(ctx, path, init) {
  const response = await panelFetch(ctx, path, init);
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // 留给下面按状态码报错。
  }
  if (!response.ok) {
    const errText =
      typeof body?.error === "string"
        ? body.error
        : body?.error?.message || body?.message || text.slice(0, 200) || `HTTP ${response.status}`;
    const error = new Error(errText);
    error.status = response.status;
    error.body = body;
    throw error;
  }
  return body;
}

function decodeDataUrl(dataUrl) {
  const match = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(String(dataUrl ?? ""));
  if (!match) return null;
  const body = match[2] ? Buffer.from(match[3], "base64") : Buffer.from(decodeURIComponent(match[3]));
  return { body, mimeType: match[1] || "application/octet-stream" };
}

async function uploadMediaToPanel(ctx, reference, namePrefix) {
  let body;
  let mimeType = reference.mimeType || "application/octet-stream";

  const inline = decodeDataUrl(reference.dataUrl);
  if (inline) {
    body = inline.body;
    mimeType = inline.mimeType || mimeType;
  } else if (/^https?:\/\//i.test(String(reference.url ?? ""))) {
    const res = await fetch(reference.url, { signal: ctx?.signal });
    if (!res.ok) throw new Error(`下载参考素材失败：HTTP ${res.status}`);
    body = Buffer.from(await res.arrayBuffer());
    mimeType = res.headers.get("content-type") || mimeType;
  } else {
    throw new Error("参考素材缺少可用的数据或地址");
  }

  const ext = EXTENSIONS[String(mimeType).split(";")[0].trim().toLowerCase()] ?? "bin";
  const form = new FormData();
  form.append("file", new Blob([body], { type: mimeType }), `${namePrefix}.${ext}`);
  form.append("overwrite", "true");

  const saved = await panelJSON(ctx, "/api/comfy/upload/file", { method: "POST", body: form });
  if (!saved?.name) throw new Error("Zealman 面板上传参考素材失败：未返回文件名");
  return saved.name;
}

async function resolveMediaValue(ctx, reference, namePrefix) {
  const dataUrl = String(reference?.dataUrl ?? "").trim();
  if (dataUrl) {
    if (dataUrl.length <= MAX_INLINE_BASE64_BYTES) return dataUrl;
    return uploadMediaToPanel(ctx, reference, namePrefix);
  }
  const url = String(reference?.url ?? "").trim();
  if (/^https?:\/\//i.test(url)) return url;
  return uploadMediaToPanel(ctx, reference, namePrefix);
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await fn(items[index]);
      }
    }),
  );
  return results;
}

function errorMessageOf(body, fallback) {
  if (typeof body?.error === "string" && body.error.trim()) return body.error.trim();
  if (typeof body?.error?.message === "string" && body.error.message.trim()) return body.error.message.trim();
  if (typeof body?.message === "string" && body.message.trim()) return body.message.trim();
  return fallback;
}

/** @type {NonNullable<import("@beeftv/plugin-sdk").ProviderModule["models"]>} */
export async function models(ctx) {
  const data = await panelJSON(ctx, "/api/workflow/list");
  const list = Array.isArray(data?.workflows) ? data.workflows : [];
  if (list.length === 0) {
    throw new Error("Zealman 面板里还没有已保存的 API 工作流卡片。请先在面板「API 生成」页导入并保存工作流。");
  }

  const resolved = await mapLimit(list, 8, async (item) => {
    const id = String(item?.id ?? "").trim();
    if (!id) return null;
    try {
      const cfg = await panelJSON(ctx, `/api/workflow/config/${encodeURIComponent(id)}`);
      const capability = inferWorkflowCapability(id, cfg?.workflow_template);
      if (!capability) return null;
      return {
        id,
        displayName: formatDisplayName(id),
        capability,
      };
    } catch (error) {
      ctx?.log?.(`读取 Zealman 工作流 ${id} 失败：${error.message}`);
      const fallbackCap = inferWorkflowCapability(id, null);
      return fallbackCap ? { id, displayName: formatDisplayName(id), capability: fallbackCap } : null;
    }
  });

  const valid = resolved.filter(Boolean);
  if (valid.length === 0) {
    throw new Error("未在 Zealman 面板里发现可产出视频、图片或音频的 API 工作流。");
  }
  return valid;
}

/** @type {import("@beeftv/plugin-sdk").ProviderModule["submit"]} */
export async function submit(request, ctx) {
  const workflowId = String(request?.model ?? "").trim();
  if (!workflowId) {
    return { status: "failed", message: "请选择一个 Zealman 工作流卡片" };
  }

  let inputValues;
  try {
    inputValues = buildInputValues(request);
    const key = String(request?.extra?.idempotencyKey ?? Date.now()).replace(/[^\w-]/g, "").slice(0, 32);

    const images = (request?.images ?? []).filter((item) => item && item.role !== "mask").slice(0, 9);
    for (let i = 0; i < images.length; i += 1) {
      inputValues[`ref_image_${i}`] = await resolveMediaValue(ctx, images[i], `${key}-img-${i}`);
    }

    const videos = (request?.videos ?? []).filter(Boolean).slice(0, 1);
    for (let i = 0; i < videos.length; i += 1) {
      inputValues[`ref_video_${i}`] = await resolveMediaValue(ctx, videos[i], `${key}-vid-${i}`);
    }

    const audios = (request?.audios ?? []).filter(Boolean).slice(0, 3);
    for (let i = 0; i < audios.length; i += 1) {
      inputValues[`ref_audio_${i}`] = await resolveMediaValue(ctx, audios[i], `${key}-aud-${i}`);
    }
  } catch (error) {
    if (ctx?.signal?.aborted) throw error;
    return { status: "failed", message: error.message || "准备参考素材失败" };
  }

  let queued;
  try {
    queued = await panelJSON(ctx, "/api/workflow/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        source: "api",
        workflow_id: workflowId,
        input_values: inputValues,
      }),
    });
  } catch (error) {
    if (error.status === 400 || error.status === 404) {
      return { status: "failed", message: error.message };
    }
    throw error;
  }

  if (queued?.success === false) {
    return { status: "failed", message: errorMessageOf(queued, "Zealman 面板拒绝了该生成任务") };
  }
  const promptId = String(queued?.prompt_id ?? "").trim();
  if (!promptId) {
    throw new Error("Zealman 面板未返回 prompt_id，请检查 ComfyUI 是否正在运行");
  }
  return { taskId: promptId, status: "pending" };
}

/** @type {import("@beeftv/plugin-sdk").ProviderModule["query"]} */
export async function query(taskId, _request, ctx) {
  const data = await panelJSON(ctx, `/api/workflow/result?prompt_id=${encodeURIComponent(String(taskId ?? ""))}`);

  if (data?.success === false || data?.error) {
    return {
      taskId,
      status: "failed",
      message: errorMessageOf(data, "Zealman 工作流执行失败"),
    };
  }

  if (data?.pending === true) {
    return { taskId, status: "processing" };
  }

  const result = collectZealmanOutputs(baseUrl(ctx), data?.results);
  if (result.images.length + result.videos.length + result.audios.length === 0) {
    return {
      taskId,
      status: "failed",
      message: "工作流已结束，但没有产出图片、视频或音频",
    };
  }

  return {
    taskId,
    status: "succeeded",
    result,
  };
}
