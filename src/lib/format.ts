/** 站点面向中文读者，展示时间统一按东八区（构建时确定，无水合偏差）；纯 Date 实现 */
const UTC_PLUS_8_MINUTES = 8 * 60;

/** 数据抓取时间距今超过这个时长，就提示「数据可能过期」 */
export const STALE_AFTER_MS = 6 * 60 * 60 * 1000;

function toShanghaiParts(iso: string) {
  const date = new Date(iso);
  const shifted = new Date(date.getTime() + (UTC_PLUS_8_MINUTES + date.getTimezoneOffset()) * 60_000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    year: shifted.getFullYear(),
    month: pad(shifted.getMonth() + 1),
    day: pad(shifted.getDate()),
    hour: pad(shifted.getHours()),
    minute: pad(shifted.getMinutes()),
  };
}

export function formatShort(iso: string): string {
  const parts = toShanghaiParts(iso);
  return `${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

export function formatFull(iso: string): string {
  const parts = toShanghaiParts(iso);
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

/**
 * 相对时间：以数据抓取时刻为基准（静态站不能锚 Date.now()，否则水合不一致且会过期）。
 * publishedAt 缺失或非法时返回 null（调用方自行决定展示）。
 * 未来时间（时钟偏差等）按「刚刚」处理，不显示负数/NaN。
 */
export function relativeTime(iso: string | null, nowIso: string): string | null {
  if (!iso) return null;
  const time = Date.parse(iso);
  const now = Date.parse(nowIso);
  if (Number.isNaN(time) || Number.isNaN(now)) return null;
  const diffMs = now - time;
  if (diffMs < 60_000) return "刚刚";
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days <= 7) return `${days} 天前`;
  return formatShort(iso);
}

/** 热度数值：过万显示 w，其余千分位 */
export function formatHeat(value: number): string {
  if (value >= 10000) return `${(value / 10000).toFixed(1).replace(/\.0$/, "")}w`;
  return value.toLocaleString("en-US");
}

/** 展示热度文案：优先契约里的 heatLabel，其次格式化 heat */
export function heatText(item: { heat?: number | null; heatLabel?: string | null }): string | null {
  if (item.heatLabel) return item.heatLabel;
  if (typeof item.heat === "number") return formatHeat(item.heat);
  return null;
}

/** 还原 RSS 摘要 / 标题里残留的常见 HTML 实体（如 `&amp;`），避免页面上原样显示 */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|apos|nbsp|#39|#x27);/gi, (entity) => {
    switch (entity.toLowerCase()) {
      case "&amp;":
        return "&";
      case "&lt;":
        return "<";
      case "&gt;":
        return ">";
      case "&quot;":
        return '"';
      case "&apos;":
      case "&#39;":
      case "&#x27;":
        return "'";
      case "&nbsp;":
        return " ";
      default:
        return entity;
    }
  });
}

/** 抓取时间距今是否已超过 6 小时（用于客户端提示数据可能过期） */
export function isDataStale(generatedAt: string, nowMs: number = Date.now()): boolean {
  const generatedMs = Date.parse(generatedAt);
  if (Number.isNaN(generatedMs)) return false;
  return nowMs - generatedMs > STALE_AFTER_MS;
}

const WEEKDAY_LABELS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 按东八区日历日 YYYY-MM-DD 求星期标签。
 * 日期按 UTC 零点解析再取 UTC 星期，避免再叠加 +08:00 偏移导致恒错一天；
 * 格式或日历日期非法（如 2026-02-31）返回空字符串。
 */
export function weekdayLabelFromDate(date: string): string {
  if (!CALENDAR_DATE_PATTERN.test(date)) return "";
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(timestamp)) return "";
  if (new Date(timestamp).toISOString().slice(0, 10) !== date) return "";
  return WEEKDAY_LABELS[new Date(timestamp).getUTCDay()] ?? "";
}
