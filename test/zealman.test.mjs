import { describe, expect, test } from "bun:test";
import {
  buildInputValues,
  collectZealmanOutputs,
  formatDisplayName,
  inferWorkflowCapability,
  mapAspectRatio,
  normalizeBaseUrl,
} from "../lib/zealman.mjs";

describe("zealman helpers", () => {
  test("normalizeBaseUrl strips trailing slashes and /api suffix", () => {
    expect(normalizeBaseUrl("https://demo.example.com:8443/")).toBe("https://demo.example.com:8443");
    expect(normalizeBaseUrl("https://demo.example.com:8443/api/v1/")).toBe("https://demo.example.com:8443");
  });

  test("mapAspectRatio maps BeefTV ratios to Zealman ResolutionSelector options", () => {
    expect(mapAspectRatio("1:1")).toBe("1:1 (Square)");
    expect(mapAspectRatio("16:9")).toBe("16:9 (Widescreen)");
    expect(mapAspectRatio("9:16")).toBe("9:16 (Portrait Widescreen)");
    expect(mapAspectRatio("16:9 (Widescreen)")).toBe("16:9 (Widescreen)");
    expect(mapAspectRatio("")).toBe("");
  });

  test("inferWorkflowCapability detects video, image, audio and skips text-only tools", () => {
    expect(inferWorkflowCapability("API-U08", { 1: { class_type: "ZealmanVideoOutput" } })).toBe("video");
    expect(inferWorkflowCapability("API-A06", { 1: { class_type: "SaveImage" } })).toBe("image");
    expect(inferWorkflowCapability("API-N2", { 1: { class_type: "SaveAudioAdvanced" } })).toBe("audio");
    expect(inferWorkflowCapability("API-Z-连通测试", {})).toBeNull();
    expect(inferWorkflowCapability("API-U00-minimax_h3提示词QWEN3.8群主版", {})).toBeNull();
  });

  test("formatDisplayName trims API- prefix and .json extension", () => {
    expect(formatDisplayName("API-U24-文武双修.json")).toBe("U24-文武双修");
  });

  test("collectZealmanOutputs resolves relative /output URLs dynamically", () => {
    const out = collectZealmanOutputs("https://panel.example.com:8443", [
      { type: "video", url: "/output/2026/demo.mp4", filename: "demo.mp4" },
      { type: "image", url: "/output/2026/frame.png", filename: "frame.png" },
    ]);
    expect(out.videos).toEqual([
      {
        kind: "video",
        url: "https://panel.example.com:8443/output/2026/demo.mp4",
        name: "demo.mp4",
        mimeType: "video/mp4",
      },
    ]);
    expect(out.images).toHaveLength(1);
  });

  test("buildInputValues maps prompt, aspectRatio, and duration", () => {
    expect(buildInputValues({ prompt: "hello", aspectRatio: "1:1", duration: 5 })).toEqual({
      prompt: "hello",
      aspect_ratio: "1:1 (Square)",
      aspect_ratio_2: "1:1 (Square)",
      value: 5,
      seconds: 5,
    });
  });
});
