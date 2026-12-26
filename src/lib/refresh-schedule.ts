/**
 * 估算下一次「可能已发布新数据」的时刻（纯函数，无 DOM / React 依赖，可在 node:test 直接导入）。
 *
 * 与 `.github/workflows/fetch.yml` 的 cron（UTC 每个偶数小时的第 7 分钟触发）保持一致：
 * - GitHub Actions 在 UTC 每个偶数小时的 :07 触发（`FETCH_CRON_MINUTE` / `FETCH_CRON_STEP_HOURS`）；
 * - 抓取 + 构建部署通常需要几分钟，按 cron 时刻之后 5 分钟估算（`FETCH_SETTLE_MS`）。
 *
 * 注意：GitHub Actions 的 schedule 是尽力而为、可能延迟甚至跳过；这里只用于估算
 * 过期提示条何时重新出现，不代表保证发布时间。
 */

/** cron 的分钟位：UTC 每小时第 7 分钟 */
export const FETCH_CRON_MINUTE = 7;
/** cron 的小时间隔：每 2 小时，落在 UTC 偶数小时（从 0 点起每 2 小时） */
export const FETCH_CRON_STEP_HOURS = 2;
/** 抓取 + 构建部署的估算耗时：cron 时刻之后 5 分钟 */
export const FETCH_SETTLE_MS = 5 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/**
 * 返回严格晚于 `nowMs` 的下一个「可能已发布新数据」的时刻（毫秒时间戳）：
 * 下一个 UTC 偶数小时的 :07 + 5 分钟 = 该偶数小时的第 12 分钟整。
 */
export function nextRefreshWindowAt(nowMs: number): number {
  const now = new Date(nowMs);
  const currentHourStartMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    now.getUTCHours(),
    0,
    0,
    0,
  );
  const currentHourIsEven = now.getUTCHours() % 2 === 0;
  // 奇数小时 → 下一个整点是偶数小时；偶数小时 → 就是当前小时
  const candidateHourStartMs = currentHourIsEven ? currentHourStartMs : currentHourStartMs + HOUR_MS;
  const windowOffsetMs = FETCH_CRON_MINUTE * MINUTE_MS + FETCH_SETTLE_MS;
  let candidateMs = candidateHourStartMs + windowOffsetMs;
  if (candidateMs <= nowMs) {
    // 已过当前窗口 → 下一个偶数小时
    candidateMs += FETCH_CRON_STEP_HOURS * HOUR_MS;
  }
  return candidateMs;
}
