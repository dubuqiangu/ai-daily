# 数据契约 v2（两个 lane 共同遵守，改这里需同步知会另一 lane）

## data/latest.json

由 `npm run fetch` 生成，前端构建时 import，Actions 每次抓取后随站点一起重新构建。

```jsonc
{
  "generatedAt": "2026-12-19T15:17:00Z",   // ISO 8601（UTC）
  "sources": [
    {
      "id": "tldr-ai",
      "label": "TLDR AI",
      "group": "newsletter",
      "enabled": true,
      "site": "https://tldr.tech/ai", // 来源官网/榜单页（非 feed 端点），前端源名外链跳这里
      "ok": true,
      "itemCount": 20,          // 最终 items[] 中归属于该源的条目数：主来源 sourceId 命中 + matchedSources 命中（去重/截断之后）
      "fetchedCount": 20,       // 本轮抓到的原始条目数（0 表示抓取失败或 0 条）
      "error": "HTTP 403 ...",  // 仅 ok:false 时出现
      "stale": true,            // 可选：本轮抓取失败，沿用上一轮该源的条目
      "heatMode": "cumulative"  // 可选：该源热度是累计型指标（累计点击/被引等），条目保留 heat/heatLabel 但 heatScore=null，不参与名次分与榜单排序
    }
  ],
  "items": [
    {
      "id": "tldr-ai-1a2b3c4d",          // {sourceId}-{sha1(url)前8位}，全局唯一
      "title": "OpenAI releases ...",
      "url": "https://...",              // 必须是原文链接（非聚合站自身页面）
      "sourceId": "tldr-ai",
      "group": "newsletter",             // github | ai-news | official | papers | newsletter | cn
      "heat": 612,                       // 原生热度数值（可空）：star增量/points/upvotes/点击等
      "heatLabel": "+612↑",              // 展示用热度文案（可空）
      "heatScore": 100,                  // 源内名次分 0-100（可空，无 heat 的源一律 null）
      "matchedSources": ["trendshift"],  // 同 URL 也被这些源收录（跨源去重后的附带信息，可空数组）
      "publishedAt": "2026-12-19T06:00:00Z", // 可空
      "summary": "一句话摘要",           // 可空；来源原文摘要或 AI 生成
      "summarySource": "feed"            // "feed" | "ai" | null
    }
  ]
}
```

### 规则（v2 修订）

- `group` 枚举固定六种（`github | ai-news | official | papers | newsletter | cn`，`official` 为第 12 轮新增，展示名第 14 轮由「厂商官方」改为「官方动态」），页面导航按此渲染。
- **heatScore 定义（源内名次分）**：同源内按 `heat` 降序排名 `r`（1-based，`heat` 相同按 `publishedAt` 降序），
  `heatScore = Math.max(0, 100 - (r - 1) * 10)`（第 1 名 100、第 2 名 90 … 第 10 名 10、第 11 名起 0）。
  - 无 `heat` 的条目 `heatScore = null`；无 `heat` 的源全部 null。
  - **累计型指标不参与名次分**：`sources[]` 可声明 `heatMode: "cumulative"`（累计点击、被引次数等随时间只增不减的量）。
    该类源的条目保留 `heat` / `heatLabel` 供展示，但 `heatScore = null`，因此不会进入跨源榜/每日要点的名次排序（按 `publishedAt` 参与时间排序），
    避免几周前的旧条目凭累计数字霸占「今日热度」。目前 `hellogithub`（累计点击）与关闭中的 `semantic-scholar`（被引）属于此类。
  - 跨源排序统一用 **heatScore 降序 → publishedAt 降序 → id**；无 heatScore 的条目排在带分数条目之后、按 publishedAt 降序。
  - 这样各源第 1 名同为 100 分，跨源榜单天然近似轮转，不会单源霸榜；原始指标仍通过 `heatLabel` 展示。
  - **必须在去重与 per-source cap 之后计算**（保证名次只针对最终保留的条目）。
- 抓取失败的源不出现在 items（除非 `stale:true` 沿用上轮条目），但必须出现在 sources 里且 `ok:false` 并带 `error`。
- `itemCount` 是最终归属条数（主来源 `sourceId` 命中 + 其余条目 `matchedSources` 命中的数量之和，合并条目对双方都计入贡献）；`fetchedCount` 是抓取原始条数。页面展示/图表统一用 `itemCount`。
- 抓取结果 0 条的启用源视为 `ok:false`（防止解析器失效被静默当成功）。
- 去重：先做 URL 规范化（去 `utm_*`/`ref` 等跟踪参数、统一小写 host、去末尾斜杠、arXiv 去 `vN`），同 URL 跨源合并为一条，
  保留规则：非累计源（`heatMode` 非 cumulative）优先于累计源；同为非累计源时有 heat 的优先，其次发布时间较新者；被合并来源写入 `matchedSources`。
- 归档 `data/YYYY-MM-DD.json`：**每次成功抓取都覆盖写当天归档**（反映当天最新快照）；日期按 **Asia/Shanghai** 计算。
- 全源失败时**不得写入** latest.json / 归档，保持上一轮文件不变并非零退出。
- 部分源失败时沿用上一轮该源的 items（source 标 `ok:false, stale:true, error`）。
- `publishedAt` 缺失时前端不渲染时间；不得用 0 代替缺失的热度（`?? 0` 是 bug，用 `null`）。

## data/YYYY-MM-DD.json

每日归档，结构与 latest.json 相同，日期为 Asia/Shanghai 当天日期，每次成功运行覆盖写。

## docs/daily/YYYY-MM-DD.md

每日摘要文档，人可读。日期按 **Asia/Shanghai**。外部来源的标题/摘要/URL 拼入前**必须做 Markdown 转义**（防注入/防破坏链接）。

```markdown
# AI 日报 · 2026-12-19

> 共 N 条，来自 M 个源 · 抓取于 2026-12-19 23:17（UTC+8） · 由 ai-daily 自动生成

## 今日概要
（仅当启用 AI 摘要时出现：2-3 句完整句子的当日全局概要，约 120-220 字，基于各组要点，不得编造）

## 🔥 今日要点
- **[标题](url)** — 摘要（来源：机器之心）

## GitHub 热榜
1. **[标题](url)** +612↑ — 摘要（来源：HelloGitHub）

（每组列 topPerGroup 条；组内按 heatScore 降序→publishedAt 降序，无 heatScore 的按时间；至少标注该组总数与"完整列表见站点"）
```

- 来源写 `label`（不是 `sourceId`）。
- 今日要点取法：每组按其排序取前 2 条，且优先不同源（某组前两条若同源，则第 2 条改为该组下一个不同源的条目）。
- 日报里的条目摘要（`—` 后文本）需截断到约 150 字以内（超长抓取导语不整段贴入），`items[].summary` 保持原样（前端列表自行 clamp，AI 摘要防编造上限 60 字）。

## AI 摘要（可选）

- 环境变量：`ENABLE_AI_SUMMARY`（`1` 或 `true` 均可）+ `LLM_BASE_URL` / `LLM_API_KEY`（或 `FURRYVG_NIM_API_KEY` 回退）/ `LLM_MODEL`（OpenAI 兼容）。
  本地支持从项目根 `.env` 读取（不引入新依赖，自己写小解析器）。
  当前实测配置为 `furryvg-nim`：`https://ai.furry.vg/v1` + `z-ai/glm-5.3-flash`（reasoning 模型，调用需为 `reasoning_content` 预留 `max_tokens` 余量）。
- 行为：
  1. **逐条摘要**：对每组按排序取前 `topPerGroup` 条中 `summary` 为空的条目，一次调用返回 JSON 数组 `[{"index":1,"summary":"..."}]`；
     校验条数与长度（≤60 字）后回填 `item.summary`、`item.summarySource="ai"`；已有原文摘要的条目不覆盖，且已是 `summarySource="ai"` 的条目在后续运行中保持 `ai`（不会被改标为 `feed`）。
  2. **今日概要**：一次调用生成 2-3 句完整中文句子（约 120-220 字，每句以句号/问号/叹号结束），写入 md 的 `## 今日概要` 节；结果经 `clampOverviewAtSentenceBoundary(raw, 240)` 按句末标点（。！？；）收束，无句末标点时按逗号/顿号收束补「。」，**绝不从句子中间截断并追加「…」**；保留 ≥20 字最短校验与重试逻辑。
  3. 回填后的 items **写回 data/latest.json 与当天归档**，前端列表即可显示 AI 摘要。
  4. Prompt 必须包含：仅依据给定标题（与来源）撰写，不得补充未出现的事实，不确定则中性表述。
  5. 任何失败/超时/解析失败：跳过 AI 部分并保留原文摘要与纯聚合 md，绝不中断流程。

## 日报总览卡与摘要回退（第 9 轮新增）

- `src/lib/daily-overview.ts` 纯函数为日报页总览卡与首页「今日日报」卡提供同一份摘要：`resolveDailyOverview(doc)` 优先用 `doc.overview`（`source: "overview"`，结尾悬空 `…`/`...` 时退到最近完整分句并补句号）；缺失时 `generateDailyOverview(doc)` 由统计行、分组条数、今日要点确定性拼出 2-3 句（`source: "generated"`，只用文档已有字段、不用省略号、每句以「。」收尾）；`doc.unknown` 或无数据返回 `null`（整卡不渲染）。生成摘要须展示 `DAILY_OVERVIEW_GENERATED_NOTE`（「根据本期分组与要点数据整理」）。
- `buildDailyGroupBreakdown(doc)`：只保留有条目的分组，按条数降序（同数按原顺序），`sharePercent` 四舍五入；`totalCount` 优先于 `entries.length`；`href` 回退 `/group/<groupId>/`。
- 日报页 `DailyPage.astro`：本期数字（条目/来源/覆盖分组/各组条数与占比）只由 `DailyOverviewCard.astro` 呈现，页头统计条与右栏旧「本期概况」已移除；右栏改为「本期目录」页内锚点（`#daily-highlights`、`#daily-section-N`，`scroll-mt-24`）。
- 卡内刷新 `OverviewRefreshButton.tsx` 复用 `useFeedRefresh(generatedAt, { watchVisibility: false })`（静默可见性检查只由顶栏负责）；文案口径为「检查站点是否已发布新构建」，不暗示重新生成总结；`meta.json` 协议不变。

## 首页周榜（第 10 轮新增）

首页「全站热门 Top 10」并列增加周榜（日榜 / 周榜分段切换），数据来自 `data/YYYY-MM-DD.json` 归档，不新增抓取协议或 data 文件：

- **数据来源与汇总时机**：构建期由 `src/pages/index.astro` frontmatter（Node 侧）调用 `loadWeeklyBoard()`（`src/lib/weekly-archives.ts`，仅服务端），读取 `data/` 下文件名匹配 `^\d{4}-\d{2}-\d{2}\.json$` 的归档，经纯函数 `buildWeeklyBoard` 汇总后作为 `weekly` prop 传给 `TopBoard`（`client:load`）。不修改 `data/latest.json`、归档格式与 `fetch.yml`。
- **窗口**：以归档中最大日期为锚点 `anchorDate`，取 `[anchorDate - (windowDays - 1) 天, anchorDate]` 内的归档（`WEEKLY_WINDOW_DAYS = 7`，按日历日、闭区间，日期计算用 UTC 以免时区漂移）；缺失日期自然跳过；`days` 为实际存在归档的日期升序数组。`days.length < windowDays` 时前端必须如实标注「近 7 天 · 已有 N 天」，不得声称完整 7 天。
- **合并**：同 `url` 跨天合并为一条（URL 在抓取期已规范化）。`daysOn` = 出现过的归档天数（按日期去重）；`scoredDays` = 该 URL 有数值 `heatScore` 的天数；`totalScore` = 各天 `heatScore` 之和（仅 `typeof heatScore === "number"` 才累加，`null` 不当 0 也不计入）；`bestScore` = 各天数值 `heatScore` 最大值，从未计分则 `null`。
- **代表字段**（`id/title/url/sourceId/group/heat/heatLabel/publishedAt/summary/summarySource/matchedSources`）取该 URL 在窗口内**最后一次出现**的归档条目；周榜条目的 `heatScore` 固定为 `null`（周榜不是单日名次分，前端不得把单日 `heatScore` 当周榜分展示）。
- **排序 `compareWeeklyEntries(a, b)`（契约统一）**：`scoredDays > 0` 的排在从未计分之前 → `totalScore` 降序 → `daysOn` 降序 → `bestScore` 降序（`null` 最后）→ `publishedAt` 降序（无时间最后）→ `id` 升序。从未计分的条目按 `publishedAt` 降序 → `id` 升序。累计型源（`heatScore = null`）因此不会靠累计数字进入计分排名，但仍在未计分段按时间展示（与日榜对无分条目的处理一致）。
- **候选池**：按代表 `sourceId` 分组，各取周榜排序前 `WEEKLY_PER_SOURCE_CAP = 12` 条，再对合并后的池按 `compareWeeklyEntries` 全局排序。与日榜 `topBoardItems(12)` 同理：任意分组 / 任意隐藏源组合下的前 10 都在池内，静态站不必把全量归档条目序列化进 HTML。
- **纯函数模块 `src/lib/weekly-board.ts`**（无 Node/DOM 依赖，`tests/` 可直接 import）导出：`WEEKLY_WINDOW_DAYS`（7）、`WEEKLY_PER_SOURCE_CAP`（12）、`selectWeeklyArchiveDates(availableDates, anchorDate, windowDays?)`、`buildWeeklyBoard(archives, options?)`、`compareWeeklyEntries(a, b)`。`buildWeeklyBoard` 对同一日期重复传入时以后出现者为准；跳过 `url` 为空白的条目；无归档时返回 `{ anchorDate: "", windowDays, days: [], entries: [] }`。
- **服务端读取 `loadWeeklyBoard(dataDir?)`**：目录缺失、文件解析失败或日期非法时跳过该文件/返回空 `WeeklyBoard`，不抛错中断构建。
- **类型**：
  ```ts
  export interface WeeklyBoardEntry extends FeedItem {
    heatScore: null;
    totalScore: number;
    daysOn: number;
    scoredDays: number;
    bestScore: number | null;
  }
  export interface WeeklyBoard {
    anchorDate: string;          // 最新归档日期 YYYY-MM-DD；无归档时为 ""
    windowDays: number;          // 7
    days: string[];              // 实际纳入的归档日期，升序
    entries: WeeklyBoardEntry[]; // 已按 compareWeeklyEntries 全局排序的候选池
  }
  ```
- **前端 `TopBoard`**：新增「日榜 | 周榜」分段切换（默认日榜，`aria-pressed` 按钮或 tablist，键盘可达，触控目标符合 DESIGN.md）；日榜行为与文案保持不变；周榜与分组 chips、信息源隐藏筛选、未读标记、空态逻辑联动；周榜使用 `scoredDays` / `totalScore` / `bestScore` 判定与画条，条目展示「上榜 N 天」与累计分；热度说明行在周榜下切换为周榜口径（近 7 天归档、每天沿用同一套源内名次分累加、可见天数为 `days.length` / 7）。

## 构建产物 meta.json（刷新检查）

由 `src/pages/meta.json.ts` 在构建期生成（静态端点 `/meta.json`，子路径部署时客户端经 `withBase("/meta.json")` 访问），只含元信息，不含凭据或完整数据：

```jsonc
{
  "generatedAt": "2026-12-19T17:20:07.042Z", // 与 data/latest.json 的 generatedAt 相同
  "itemCount": 466,
  "sourceCount": 27
}
```

前端刷新规则（`src/lib/refresh.ts` + `RefreshButton.tsx` + `FreshnessNotice.tsx`）：

- 客户端带 `cache: "no-store"` 与时间戳查询参数请求 `meta.json`，与当前页面内嵌的 `generatedAt` 比较：
  - 相同 → 提示「已是最新数据」；
  - 远端更晚 → 带 `?r=时间戳` 重新加载当前页（localStorage 偏好保留）；
  - 请求失败 / 非 2xx → 明确报错并可重试，不静默。
- 纯静态站不提供「服务端重新抓取」；真正更新数据仍由 `fetch.yml`（定时 + `workflow_dispatch`）完成，本地用 `npm run refresh`。
- 页面重新可见且距上次检查超过 5 分钟时静默检查，有新版本只显示非侵入提示，不强制自动刷新。

## 构建期静态端点（第 7 轮新增）

- `/search-index.json`：`src/pages/search-index.json.ts` 构建期生成，`buildSearchIndex(feed)` 输出 `{ generatedAt, total, entries[] }`；条目为精简 `SearchEntry`（id/title/url/sourceId/sourceLabel/group/publishedAt，可选 summary≤200 字/summarySource/heat/heatLabel/heatScore/heatMode/matchedSources），仅客户端在 `/search/` 懒加载并模块级缓存，不包含任何凭据。
- `/rss.xml`：RSS 2.0（`application/rss+xml; charset=utf-8`），每日一期一条（最多 30 期，新→旧），`link`/`guid` 为 `/daily/<date>/` 绝对地址，`pubDate` 按东八区当天 00:00 转 RFC 822，描述优先今日概要（先解码 HTML 实体再 XML 转义，≤300 字），`atom:link rel="self"` 指向 `/rss.xml`。
- `/sitemap.xml`：首页（聚焦）、6 个分组、`/daily/`、各期日报、`/about/`；绝对地址含 `BASE_PATH`；排除 404、`meta.json`、`search-index.json`、`/search/`；`lastmod` 首页/分组/关于取 `generatedAt` 的东八区日期，`/daily/` 取最新日报日期，各期日报取日期。
- `/robots.txt`：`User-agent: *\nAllow: /\n`，配置 `SITE_URL` 时附 `Sitemap: <绝对地址>/sitemap.xml`。
- SEO 纯函数（`src/lib/seo.ts` / `xml.ts` / `rss.ts` / `sitemap.ts`）不依赖 Astro/DOM，可被 `tests/` 直接 import；绝对 URL 规则统一为 `new URL(withBase(path), origin)`，无 `SITE_URL` 时跳过 canonical / og:url / og:image / JSON-LD。JSON-LD 序列化需转义 `<`/`>`/`&` 与 U+2028/U+2029。
- `/daily/` 与 `/daily/<最新日期>/` 内容相同，前者 canonical 指向后者；`/search/` canonical 固定为路径不带 `?q=`；`404.html` 输出 `noindex` 且无 canonical/JSON-LD。

## 运维可观测性（第 7 轮新增）

- `scripts/diagnose.mjs --summary`：默认/`--strict` 行为不变；`--summary` 在控制台诊断后生成 GFM 摘要（`buildMarkdownSummary` 纯函数），设置 `GITHUB_STEP_SUMMARY` 时追加写入，否则打印 stdout。
- `fetch.yml`：`permissions` 含 `contents: write` + `issues: write`；`Generate daily digest` 后执行 `node scripts/diagnose.mjs --summary`（exit 0，非硬门禁）；失败时自动创建/评论固定标题 `[ops] 定时抓取失败` issue，成功后评论并关闭；issue 步骤 `continue-on-error` 不掩盖原始失败。
- `pages.yml`：`push` + `workflow_dispatch` + `workflow_run`（`fetch` 完成且 `conclusion == 'success'`；因默认 `GITHUB_TOKEN` push 不触发 `push` 事件）；构建前 `data/latest.json` 年龄 >12h 发 `::warning::`；构建导出 `generatedAt` 供部署后冒烟断言；冒烟请求带 `?smoke=<run_id>` 绕 Pages CDN 缓存，断言首页 200 且含 canonical、`meta.json.generatedAt` 等于本次构建值；冒烟步骤 `continue-on-error` 仅告警，不改变部署成功结论。

## 产品与营销口径（第 11 轮新增）

- 定位一句话：`一页看完今天 AI 与开源热点`；首页 H1 `今日 AI 与开源热点`、title `今日 AI 与开源热点 · AI 日报`、默认 description / `SITE_DESCRIPTION` / RSS `CHANNEL_DESCRIPTION` 统一为 `聚合 GitHub 热榜、AI 新闻、官方动态、论文、Newsletter 与中文源，按热度排序并直达原文；可订阅 RSS。`（第 12 轮加入该组，第 14 轮改名「官方动态」）。不承诺实时 / 全网 / 最全 / AI 概要必现。
- 分享链接口径：日报页 `/daily/<date>/`、`/daily/` → 最新一期、首页 `/`；仅客户端点击时读 `location`；`复制本期链接` 用 `navigator.clipboard` → `execCommand` 回退 → 失败提示；`分享` 仅在 `navigator.share` 可用时渲染，取消不报错。
- 热榜说明行如实说明 `Newsletter`、`中文源` 与 `官方动态` 暂无 `heatScore`、不进入日榜按热度排序也不计入周榜累计分（切到这三个分组按发布时间排列）；不伪造热度分。
- `/about/` 为纯静态信任页，数字从 `feed` / `dailyDates` 构建期插值，不写死条数；页脚允许且仅允许新增 `关于本站` 与 GitHub 仓库两个文字链接。
- SEO：`/search/` 输出 `noindex` 并从 `sitemap.xml` 移除；`sitemap.xml` 用 `/about/` 替代（第 12 轮后共 11 个地址，随日报期数增长：首页（聚焦）、6 个分组、`/daily/`、各期日报、`/about/`）。
- 不新增依赖、不新增 localStorage 键、不引入第三方追踪脚本、不使用虚构订阅数 / 读者数。

## 官方动态源与分组（第 12 轮新增，第 14 轮改名）

- 分组 `official`（label `官方动态`，description `AI 公司官网与官方账号的一手发布`，短 chip `官方`），顺序在 `ai-news` 之后、`papers` 之前：`github, ai-news, official, papers, newsletter, cn`；`scripts/lib/types.ts` 的 `Group`、`scripts/lib/config.ts` 的 `GROUP_VALUES`、`scripts/generate-daily.ts` 的 `GROUP_ORDER`/`GROUP_TITLES`、`scripts/diagnose.mjs` 的 `GROUP_ORDER`、`src/lib/types.ts` 的 `GroupId`、`src/lib/data.ts` 的 `GROUPS`、`TopBoard` 的 `GROUP_CHIPS`、`src/lib/search.ts` 的 `SEARCH_GROUP_CHIPS`、`src/lib/daily-document.ts` 的 `GROUP_ALIASES` 均须同步。
- `sources.yaml` 新增过滤预设 `official-recent`（`maxAgeDays: 30`）；`official` 组共 34 条：31 个启用源（17 个官网博客 RSS + 14 个官方 YouTube 频道 Atom RSS，全部 `type: rss`，均无热度、按发布时间展示；高频源用源级 `filter.maxAgeDays` 收窄，低频源放宽到 45 天，`meta-newsroom` 用 `ai-news-keywords`）+ 3 个未启用社交源（`x-openai`、`weibo-moonshot`、`bili-moonshot`，`type: rsshub`、`enabled: false`，需自建 RSSHub，X 另需 `TWITTER_AUTH_TOKEN`）。总源数 30 → 64（启用 58 / 未启用 6）。
- 官方源无 `heat`/`heatScore`，与 Newsletter、中文源同属「暂未提供排名分」：不进入日榜按热度排序、不计入周榜累计分，切到该分组按发布时间排列；热榜说明行（`DAILY_HEAT_NOTE`/`WEEKLY_HEAT_NOTE`）与 `/about/` 的「已知不足」须如实写明三组。
- 已知不可直接抓取的平台与公司（详见 `README.md`「官方源与社交账号调研（2026-12-25）」）：X/Nitter/xcancel 不可用；微博/公众号/知乎/B站需自建 RSSHub（部分需 cookie/Puppeteer）；LinkedIn/Instagram/Facebook 无公开 RSS；xAI 全站 403、Meta AI 400、Microsoft AI feed 空、Cohere/Perplexity/Scale/Figure/Runway/Databricks/Stability 无 feed；中国公司（DeepSeek/智谱/MiniMax/字节 Seed/百度 ERNIE/腾讯混元/Kimi/上海 AI Lab/ModelScope/BAAI）无官方博客 feed，Qwen GitHub 博客已停更。
- 首页 `GroupCards` 仅在分组数为奇数时让最后一张横跨整行；空分组（当前数据尚未包含 `official` 条目时）须有体面空态；`/about/` 的来源列表只渲染有来源的分组，分组数动态插值；`index.astro` 的分组数用 `GROUPS.length` 动态插值。

## 站内链接新标签页（第 13 轮新增）

- 所有站内页面 `<a>`（`href` 来自 `withBase(...)`）带 `target="_blank" rel="noopener noreferrer"`，可访问名（`title` 或 `aria-label`）含「新窗口」；页内锚点（`#main-content`、`#daily-highlights`、`#daily-section-N`）与站外链接保持不变；不新增可见文字/图标、JS、依赖或 localStorage 键。
- 起因：用户在「官方动态」（时称「厂商官方」）偶发遇到条目标题在当前页打开。站点构建产物复核（685 个站内页面链接全部带 `_blank`、76 个页内锚点未误加、2318 个外链 `target/rel` 完整）与无头点击均证明站点输出正确；根因定位为用户浏览器 Tampermonkey 脚本「网页加速器」（instant.page 分支，uid `51fe3af3`）开启「加速链接在当前页打开」（`enable_target_self: true`）时，在 `mouseover` 65ms 后对任意链接执行 `linkElement.target = '_self'`，导致悬停后点击偶发同页打开。解决方式：用户在 Tampermonkey 中取消勾选该选项或对该站禁用脚本（站点侧无法阻止用户脚本改写 DOM 属性）。

## 分组改名：官方动态（第 14 轮新增）

- `official` 的展示名「厂商官方」→「官方动态」：`src/lib/data.ts` `GROUPS.label`、`scripts/generate-daily.ts` `GROUP_TITLES.official`、`SITE_DESCRIPTION` / `CHANNEL_DESCRIPTION`、`/search/` description、`/about/` 文案、`TopBoard` 的 `DAILY_HEAT_NOTE` / `WEEKLY_HEAT_NOTE`、`README.md`、`sources.yaml` 分组注释。
- 不改 `group: "official"` id、顺序、颜色、description「AI 公司官网与官方账号的一手发布」与短 chip「官方」；排序口径不变（31 个源均无 `heat` → `heatScore = null` → 按 `publishedAt` 倒序，同时间按 id；不进入按热度日榜、不计入周榜累计分）。
- 历史归档 `docs/daily/*.md` 的 `## 厂商官方` 不改写；`src/lib/daily-document.ts` `GROUP_ALIASES` 对 `official` 保留 `["官方动态", "厂商官方", "官方"]`，新旧归档都能解析；新生成的日报用「官方动态」。日报页（`DailyPage.astro`）分组标题 / `aria-label` / 目录项改为 `section.groupLabel ?? section.heading`，旧归档在页面上也显示「官方动态」。
- `tests/` 如有构建产物断言，应保持：站内页面链接 `target="_blank"` + `rel` 含 `noopener`、页内锚点无 `target`。

## 信息聚焦（第 15 轮新增，第 16 轮按审查修订）

- 首页默认聚焦优先：`index.astro` 在 masthead 后、`DailyDigestCard` 前渲染 `FocusBoard`（`src/components/focus/FocusBoard.tsx` + `FocusEntryRow.tsx` + `focus-rules.ts`，React island，不再传 `nowIso`）；`Header` 首项 label「总览」→「聚焦」（`href` 仍 `/`），品牌 `aria-label` 含「返回聚焦首页（新窗口）」；原有「今日日报」卡、全站热门榜、按分组浏览等保留在下方，masthead 文案不动。404 / `DailyPage` 面包屑 / `search.astro` noscript 回退 / `FeedList` 空态的「总览」同步改为「聚焦」。
- 算法纯函数 `src/lib/focus.ts` 作为桶文件 re-export 拆出的子模块（`src/lib/focus-*.ts`，不 import Astro/JSON/node；`FocusPeriod = daily | weekly | monthly`、`FOCUS_WINDOW_DAYS = 1 / 7 / 30`、`FOCUS_BOARD_SIZE = 8 / 10 / 12`、`MIN_FOCUS_SCORE = 30`、`MAX_RELATED = 8`、`FocusEntry`、`FocusRelated`、`FocusBoard`、`buildFocusBoard`、`buildFocusBoards`）+ 构建期读取 `src/lib/focus-archives.ts`（`loadFocusBoards`）与共享 `src/lib/archive-files.ts`（`weekly-archives.ts` 同用）。窗口为归档日（东八区日历日）闭区间，anchor 为最新合法归档日；**时间锚点** `anchorEnd` 取归档 `generatedAt`（可解析时），缺省回退 `anchorDate` 东八区当日 23:59:59.999（`T15:59:59.999Z`）；daily 候选：`github / ai-news / papers` 全收，`official / newsletter / cn` 只收 `publishedAt` 可解析、`published <= anchorEnd` 且 `anchorEnd - published <= 48h`；weekly / monthly 收窗口内全部归档条目。合法 `anchorDate` 但窗口内无归档时返回空榜（`anchorDate: ""`、`days: []`）。
- 去重：规范化 URL 合并（跨天跨源，含 `matchedSources`）→ 标题相似度 ≥ 0.6、时间差 ≤3 天（缺时间要求归档日有交集）、非 `github` 组并查集合并；允许同来源与同厂商合并（同厂商官网 + YouTube 同题、同源跨天近重复都合 1 条）。分词：ASCII 词 ≥3 去停用词、CJK 连续段 bigram（丢单字段）、数字/版本 token（`\d+(?:\.\d+)*`）；相似度取三路 Jaccard 最大（合并集；ASCII 双方 ≥3 词且交集 ≥2；CJK 双方 ≥3 且交集 ≥3）；双方数字 token 均非空且无交集（5.6 vs 5.7、GPT-5 vs GPT-5.1）直接不合并；URL 单元内任一条目标题命中即可合并。**高频词截断**改为相对阈值 `Math.max(400, floor(units.length × 0.25))`（原绝对值 200 在 30 天窗口会跳过 `claude/openai/模型` 等关键合并词）；遍历 posting 直接对 `findRoot` 不同的 unit 对判定并 union，不再构造全局候选对字符串 Set，结果确定（两次构建 deepEqual）。同厂商 official 源（官网 / YouTube / X / 微博 / B 站）算 1 家机构，只用于 `sourceCount` / 共现分。leader：`heatScore` 降序 → 非 YouTube → 有摘要 → `publishedAt` 降序 → `id` 升序。**来源计数与相关报道同源**：`sourceCount = 簇内机构数`（含 leader 机构）；`related: FocusRelated[]` 按机构聚合，每个 `org !== leaderOrg` 一条：有独立 leader 的机构取 `compareRelatedUnits` 最优 unit 的 `{sourceId, orgId, title, url, group}`，仅同链接收录（`matchedSources` / 同 URL 其它 occurrence）的机构填 `{sourceId: 该机构一个非 leader 来源（字典序稳定）, orgId, title: null, url: null, group: null}`；排序有标题/链接的在前、仅同链接的在后；截断 8 条，`relatedTotal = sourceCount − 1`（不截断）。标题尾部系列名/来源后缀不剥离（已知边界）。7 天归档实测：Opus 5.6 一簇（7 家 / 24 次）、OpenAI Voyager 官网 + YouTube 合 1 条、Gemini Helium 一簇；边界误并示例：`…: Mirendil Office Hours` 与 `…: Modal Office Hours`（Jaccard 0.6）。
- 聚焦分 0–130：热度 0–60（单日最高 `heatScore` × 0.6）、共现 0–30（`(机构数−1)×10` 上限 30）、持续 0–20（周/月，`(scoredDays−1)×4` 上限 20，`scoredDays` = 有数值 `heatScore` 的归档天数，不再用 `daysOn` 兜底，日榜 0）、首发 0–10（簇内同时含 `official` 与任一非 `official` 分组来源，不再要求 leader 为官方）、时效 0–10（日/周：`publishedAt` 缺失/不可解析/晚于 `anchorEnd` 记 0，否则 ≤24h 满分、每多 1 天 −3，月榜 0）。`reasons`：`multi-source / top-of-source / persistent / official-first / fresh`，`fresh` 仅真实时间戳且 ≤24h 时出现。不显示聚焦分数字。
- 配额：`MIN_FOCUS_SCORE = 30`，取消每组保底；按 `compareFocusEntries` 贪心：先 `focusScore ≥ 30` 且每组 ≤3、同 `sourceId` ≤2 → 未满放宽组上限 → 仍未满放宽来源上限（均要求 ≥30）；达标不足时榜单如实少于 8 / 10 / 12 条，不补低分条目。`tests/` 聚焦测试已拆分（`focus-clustering.test.ts` / `focus-board.test.ts` / `focus-archives.test.ts` 等）并覆盖合并、评分、配额门槛、时间锚点/未来时间戳、持续分口径、related/relatedTotal、高频词、空窗口、非法条目、确定性。
- UI 文案：`persistent` chip 用 `scoredDays`（「在榜 N 天」）；「另有 N 家来源报道」用 `relatedTotal` 渲染（同链接收录行显示「同链接收录」、截断时显示「其余 N 家略」）；空态区分「无归档」与「有归档但无达标条目」；`h2` 只含标题，范围徽章在其外；`FocusPeriodSwitch` 带 `aria-controls` 与 `Home`/`End`。隐藏源作用域提示（`index.astro` / `Sidebar.astro` / `SourcePanel.tsx`）写明：隐藏后立即过滤全站热门与列表，聚焦榜、分组卡片与每日摘要保持不变。
- 文案与禁用词规则同全站：不伪造热度、不造订阅数；外链 `_blank` + `rel="noopener noreferrer"` + 「（新窗口）」提示；不新增依赖与 localStorage 键；不写 `data/*.json` 或 `docs/daily/*.md`。

## 分工边界

- `scripts/`、`.github/workflows/`、`sources.yaml`、`data/`、`docs/daily/`、`tests/`、`README.md` → 数据 lane（fixer）
- `src/`、`astro.config.mjs`、`src/styles/` → 前端 lane（designer），视觉改动以根目录 `DESIGN.md`（Linear 基底 + 翠绿强调色，含深/浅两套 token 与组件规则）为准；其中 `src/pages/meta.json.ts` 的字段与 `data/latest.json` 的 `generatedAt` 必须一致
- 根目录共享文件（package.json / .gitignore / docs/contract.md / DESIGN.md / LICENSE / .env.example）由 orchestrator 维护
