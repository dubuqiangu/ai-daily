/// <reference types="astro/client" />
/**
 * 构建期扫描 docs/daily/*.md（数据 lane 生成）。
 * 只保存「日期 → 按需加载器」，不 eager 导入全部历史文档，避免把全部日报打进页面 bundle。
 */

const rawDocLoaders = import.meta.glob("../../docs/daily/*.md", {
  query: "?raw",
  import: "default",
});

const DATE_IN_PATH = /(\d{4}-\d{2}-\d{2})\.md$/;

const loaderByDate = new Map<string, () => Promise<unknown>>();
for (const [path, loader] of Object.entries(rawDocLoaders)) {
  const date = path.match(DATE_IN_PATH)?.[1];
  if (date) loaderByDate.set(date, loader);
}

/** 所有已有日报日期，最新在前 */
export const dailyDates: string[] = [...loaderByDate.keys()].sort().reverse();

/** 按需读取某一天日报的原始 Markdown 文本；不存在时返回 null */
export async function loadDailyMarkdown(date: string): Promise<string | null> {
  const loader = loaderByDate.get(date);
  if (!loader) return null;
  const loaded = await loader();
  if (typeof loaded === "string") return loaded;
  const defaultValue = (loaded as { default?: unknown } | null)?.default;
  return typeof defaultValue === "string" ? defaultValue : null;
}
