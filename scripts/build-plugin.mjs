#!/usr/bin/env node
/**
 * Generate a ready-to-install BeefTV declarative protocol plugin manifest
 * and channel config bound to your own Zealman Control Panel base URL.
 *
 * Usage:
 *   bun run build -- https://your-zealman-panel.example.com:8443
 *   node scripts/build-plugin.mjs https://your-zealman-panel.example.com:8443
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rawUrl = process.argv.slice(2).find((arg) => !arg.startsWith("-"));

if (!rawUrl) {
  console.error("Usage: bun run build -- <ZEALMAN_PANEL_BASE_URL>");
  console.error("Example: bun run build -- https://your-panel.example.com:8443");
  process.exit(1);
}

let parsed;
try {
  parsed = new URL(rawUrl);
  if (!/^https?:$/.test(parsed.protocol)) {
    throw new Error("URL must start with http:// or https://");
  }
} catch (error) {
  console.error(`Invalid Zealman Panel URL "${rawUrl}": ${error.message}`);
  process.exit(1);
}

const baseUrl = `${parsed.protocol}//${parsed.host}`;
const distDir = join(rootDir, "dist");
mkdirSync(distDir, { recursive: true });

const manifestTemplate = readFileSync(join(rootDir, "manifest.template.json"), "utf8");
const renderedManifest = manifestTemplate.replaceAll("__ZEALMAN_BASE_URL__", baseUrl);
JSON.parse(renderedManifest); // sanity check valid JSON

const manifestOut = join(distDir, "custom-zealman-panel.manifest.json");
writeFileSync(manifestOut, renderedManifest, "utf8");

const channelTemplate = JSON.parse(readFileSync(join(rootDir, "channel.example.json"), "utf8"));
channelTemplate.baseUrl = baseUrl;
const channelOut = join(distDir, "channel.json");
writeFileSync(channelOut, `${JSON.stringify(channelTemplate, null, 2)}\n`, "utf8");

console.log(`Generated BeefTV plugin manifest: ${manifestOut}`);
console.log(`Generated BeefTV channel config : ${channelOut}`);
console.log(`Bound Zealman Panel Origin      : ${baseUrl}`);
