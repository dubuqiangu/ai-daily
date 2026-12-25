// sources.yaml 加载与校验（非法配置直接抛错退出非零）
import { readFileSync } from "node:fs";
import { parse as parseYaml } from "yaml";
import type { FieldMap, FilterConfig, SourceConfig, SourcesFile } from "./types.ts";

const GROUP_VALUES = new Set(["github", "ai-news", "official", "papers", "newsletter", "cn"]);
const TYPE_VALUES = new Set(["rss", "rsshub", "json", "html"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isHttpUrlString(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function validateFilterConfig(raw: unknown, label: string, problems: string[]): void {
  if (!isRecord(raw)) {
    problems.push(`${label} 必须是对象`);
    return;
  }
  if (raw.maxAgeDays !== undefined) {
    if (typeof raw.maxAgeDays !== "number" || !Number.isFinite(raw.maxAgeDays) || raw.maxAgeDays <= 0) {
      problems.push(`${label}.maxAgeDays 必须是正数`);
    }
  }
  for (const arrayKey of ["includeKeywords", "excludeKeywords"] as const) {
    const value = raw[arrayKey];
    if (value === undefined) continue;
    if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string" || entry.trim().length === 0)) {
      problems.push(`${label}.${arrayKey} 必须是非空字符串数组`);
    }
  }
  if (raw.skipUndated !== undefined && typeof raw.skipUndated !== "boolean") {
    problems.push(`${label}.skipUndated 必须是布尔值`);
  }
}

function validateFieldMap(raw: unknown, label: string, problems: string[]): void {
  if (!isRecord(raw)) {
    problems.push(`${label} 必须是对象`);
    return;
  }
  const allowedKeys = new Set(["title", "url", "heat", "publishedAt", "summary", "heatLabel"]);
  for (const [key, value] of Object.entries(raw)) {
    if (!allowedKeys.has(key)) {
      problems.push(`${label}.${key} 不是受支持的字段映射键`);
      continue;
    }
    if (typeof value !== "string" || value.trim().length === 0) {
      problems.push(`${label}.${key} 必须是非空字符串`);
    }
  }
}

export function validateSourcesFile(raw: unknown, sourceLabel = "sources.yaml"): void {
  const problems: string[] = [];
  if (!isRecord(raw)) {
    throw new Error(`${sourceLabel} 校验失败：顶层必须是对象`);
  }

  const filterPresets: Record<string, unknown> = {};
  if (raw.filterPresets !== undefined) {
    if (!isRecord(raw.filterPresets)) {
      problems.push("filterPresets 必须是对象");
    } else {
      for (const [presetName, presetConfig] of Object.entries(raw.filterPresets)) {
        validateFilterConfig(presetConfig, `filterPresets.${presetName}`, problems);
        filterPresets[presetName] = presetConfig;
      }
    }
  }

  if (!Array.isArray(raw.sources) || raw.sources.length === 0) {
    problems.push("sources 必须是非空数组");
  } else {
    const seenIds = new Set<string>();
    raw.sources.forEach((entry, index) => {
      const label = `sources[${index}]`;
      if (!isRecord(entry)) {
        problems.push(`${label} 必须是对象`);
        return;
      }
      const idValue = entry.id;
      const id = typeof idValue === "string" ? idValue.trim() : "";
      const entryLabel = id ? `sources.${id}` : label;
      if (!id) {
        problems.push(`${entryLabel}.id 必须是非空字符串`);
      } else if (seenIds.has(id)) {
        problems.push(`${entryLabel}.id 重复`);
      } else {
        seenIds.add(id);
      }
      if (typeof entry.label !== "string" || entry.label.trim().length === 0) {
        problems.push(`${entryLabel}.label 必须是非空字符串`);
      }
      if (typeof entry.group !== "string" || !GROUP_VALUES.has(entry.group)) {
        problems.push(`${entryLabel}.group 必须是 github | ai-news | official | papers | newsletter | cn 之一`);
      }
      if (typeof entry.type !== "string" || !TYPE_VALUES.has(entry.type)) {
        problems.push(`${entryLabel}.type 必须是 rss | rsshub | json | html 之一`);
      }
      if (typeof entry.url !== "string" || entry.url.trim().length === 0) {
        problems.push(`${entryLabel}.url 必须是非空字符串`);
      } else if (!isHttpUrlString(entry.url.trim())) {
        problems.push(`${entryLabel}.url 必须是合法的 http(s) URL`);
      }
      if (typeof entry.site !== "string" || entry.site.trim().length === 0 || !isHttpUrlString(entry.site.trim())) {
        problems.push(`${entryLabel}.site 必须是合法的 http(s) URL`);
      }
      if (typeof entry.enabled !== "boolean") {
        problems.push(`${entryLabel}.enabled 必须是布尔值`);
      }
      if (entry.filterPreset !== undefined) {
        if (typeof entry.filterPreset !== "string" || !(entry.filterPreset in filterPresets)) {
          problems.push(`${entryLabel}.filterPreset 引用了不存在的预设`);
        }
      }
      if (entry.filter !== undefined) {
        validateFilterConfig(entry.filter, `${entryLabel}.filter`, problems);
      }
      if (entry.fieldMap !== undefined) {
        validateFieldMap(entry.fieldMap, `${entryLabel}.fieldMap`, problems);
      }
      if (entry.heatMode !== undefined && entry.heatMode !== "rank" && entry.heatMode !== "cumulative") {
        problems.push(`${entryLabel}.heatMode 必须是 rank | cumulative 之一`);
      }
    });
  }

  if (!isRecord(raw.daily)) {
    problems.push("daily 必须是对象");
  } else {
    if (typeof raw.daily.outputDir !== "string" || raw.daily.outputDir.trim().length === 0) {
      problems.push("daily.outputDir 必须是非空字符串");
    }
    if (
      typeof raw.daily.topPerGroup !== "number" ||
      !Number.isInteger(raw.daily.topPerGroup) ||
      raw.daily.topPerGroup <= 0
    ) {
      problems.push("daily.topPerGroup 必须是正整数");
    }
    if (!isRecord(raw.daily.aiSummary) || typeof raw.daily.aiSummary.enabled !== "boolean") {
      problems.push("daily.aiSummary.enabled 必须是布尔值");
    }
  }

  if (problems.length > 0) {
    throw new Error(`${sourceLabel} 校验失败：\n- ${problems.join("\n- ")}`);
  }
}

export function loadSourcesFile(sourcesPath: string): SourcesFile {
  const raw = parseYaml(readFileSync(sourcesPath, "utf8")) as unknown;
  validateSourcesFile(raw, sourcesPath);
  return raw as SourcesFile;
}

/** 合并 filterPreset 与源级 filter（源级同名键覆盖预设） */
export function resolveSourceFilter(
  source: SourceConfig,
  presets: Record<string, FilterConfig> | undefined,
): FilterConfig | undefined {
  const preset = source.filterPreset && presets ? presets[source.filterPreset] : undefined;
  if (!preset && !source.filter) return undefined;
  return { ...(preset ?? {}), ...(source.filter ?? {}) };
}

export function resolveSourceFieldMap(source: SourceConfig): FieldMap | undefined {
  return source.fieldMap;
}
