/**
 * 首页「信息聚焦」：在近 1 / 7 / 30 天归档上做跨源聚类与聚焦分排序。
 *
 * 本文件只做公共 API 汇总（桶文件），实现拆在同目录：
 *   - focus-url.ts      URL 规范化；
 *   - focus-tokens.ts   标题分词、数字冲突守卫与相似度；
 *   - focus-cluster.ts  候选过滤、机构归一、URL 单元、并查集聚类；
 *   - focus-score.ts    聚焦分、相关报道与配额选取；
 *   - focus-board.ts    日期窗口、日界锚点与三张榜组装。
 *
 * 纯函数、无 Node/DOM/Astro 依赖（tests/ 可直接 import）；不 import scripts 或 data.ts。
 * 规则概览：
 *   1. 窗口：闭区间 [anchorDate - (windowDays - 1) 天, anchorDate]（UTC 日历日，升序，缺失日期跳过）；
 *      东八区日界，锚点取归档 generatedAt，缺省回退东八区当日 23:59:59.999；
 *   2. 候选过滤：daily 只用最新归档日，official / newsletter / cn 需 publishedAt 可解析、不晚于锚点且发布 48h 内，
 *      github / ai-news / papers 全收；weekly / monthly 收窗口内全部合法条目（非空 sourceId / 字符串 title / 非空 url）；
 *   3. URL 单元：同规范化 URL 的条目跨天、跨源合并为一个 unit（来源含 matchedSources）；
 *   4. 机构归一：official 组按厂商归一（官网 / YouTube / X / 微博 / B 站算 1 家），仅用于 sourceCount / 共现分 / 相关报道；
 *   5. 标题近重复：倒排索引 + 并查集聚类，允许同来源 / 同厂商合并，仅排除 github 组、
 *      发布时间相差 > 3 天（缺时间时要求归档日有交集）；相似度取三路最大：
 *      ASCII∪CJK 合并集 Jaccard、ASCII 词路径（各 ≥3 词且交集 ≥2）、CJK bigram 路径（各 ≥3 且交集 ≥3），
 *      数字/版本 token 双方均非空且无交集时直接判不相似；≥ 0.6 合并；
 *   6. 聚焦分 0–130 = 热度 0–60 + 共现 0–30 + 持续 0–20 + 首发 0–10 + 时效 0–10；
 *   7. 配额：只收聚焦分 ≥ 30，不设每组保底 → Pass 2 每组 ≤ 3 且同 sourceId ≤ 2 →
 *      Pass 3a 放宽组上限 → Pass 3b 放宽 sourceId 上限；达标不足时如实少于 boardSize。
 */
export type {
  BuildFocusBoardOptions,
  FocusArchive,
  FocusBoard,
  FocusEntry,
  FocusPeriod,
  FocusReason,
  FocusRelated,
} from "./focus-types";
export { FOCUS_BOARD_SIZE, FOCUS_WINDOW_DAYS } from "./focus-types";
export { normalizeFocusUrl } from "./focus-url";
export {
  hasTitleNumberConflict,
  titleSimilarity,
  tokenizeTitle,
  type TitleTokens,
} from "./focus-tokens";
export { OFFICIAL_VENDOR_BY_SOURCE, sourceOrgId } from "./focus-cluster";
export { MIN_FOCUS_SCORE } from "./focus-score";
export { buildFocusBoard, buildFocusBoards, selectFocusArchiveDates } from "./focus-board";
