# 数据契约 v2

本文是**数据字段、计算规则与构建期静态端点**的权威说明：`data/latest.json`、每日归档、日报 Markdown、首页周榜、信息聚焦与 `/meta.json` 等端点。信息源配置见 [CONFIG.md](CONFIG.md)，工作流与排障见 [OPERATIONS.md](OPERATIONS.md)，前端视觉与交互规范见 [DESIGN.md](../DESIGN.md)。

> 第 20 轮新增的 `/sources/` 来源状态页、6 个分组 RSS 与 CollectionPage JSON-LD 均只读取既有字段，`data/latest.json` 契约 v2 无字段变化。

## data/latest.json

由 `npm run fetch` 生成，前端构建时读取，Actions 每次抓取后随站点一起重新构建。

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
      "heatMode": "cumulative"  // 可选：累计型热度，条目保留 heat/heatLabel 但 heatScore=null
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
      "summary": "一句话摘要",           // 可空；来源原文摘要或 AI 概要
      "summarySource": "feed"            // "feed" | "ai" | null
    }
  ]
}
```

### 规则（v2 修订）

- `group` 枚举固定六种，顺序固定：`github → ai-news → official → papers → newsletter → cn`；展示名依次为 GitHub 热榜 / AI 新闻 / 官方动态 / 论文 / Newsletter / 中文源，页面导航按此渲染。
- **heatScore 定义（源内名次分）**：同源内按 `heat` 降序排名 `r`（1-based，`heat` 相同按 `publishedAt` 降序），
  `heatScore = Math.max(0, 100 - (r - 1) * 10)`（第 1 名 100、第 2 名 90 … 第 10 名 10、第 11 名起 0）。
  - 无 `heat` 的条目 `heatScore = null`；无 `heat` 的源全部 `null`。
  - **累计型指标不参与名次分**：`sources[]` 可声明 `heatMode: "cumulative"`（累计点击、被引次数等随时间只增不减的量）。
    该类源的条目保留 `heat` / `heatLabel` 供展示，但 `heatScore = null`，因此不参与源内名次分与跨源热榜（全站热门日榜 / 周榜），在按时间排序的场合按 `publishedAt` 参与排序，避免几周前的旧条目凭累计数字霸占「今日热度」。目前 `hellogithub`（累计点击）与关闭中的 `semantic-scholar`（被引）属于此类。
    信息聚焦榜中累计型条目热度分记 0，仍可因多来源共现、首发、时效等入选（见「信息聚焦」）。
  - 跨源排序统一用 **heatScore 降序 → publishedAt 降序 → id**；无 heatScore 的条目排在带分数条目之后、按 publishedAt 降序。
  - 这样各源第 1 名同为 100 分，跨源榜单天然近似轮转，不会单源霸榜；原始指标仍通过 `heatLabel` 展示。
  - **必须在去重与 per-source cap 之后计算**（保证名次只针对最终保留的条目）。
- 抓取失败的源不出现在 items（除非 `stale:true` 沿用上轮条目），但必须出现在 sources 里且 `ok:false` 并带 `error`。
- `itemCount` 是最终归属条数（主来源 `sourceId` 命中 + 其余条目 `matchedSources` 命中的数量之和，合并条目对双方都计入贡献），`sum(itemCount)` 可以大于 `items.length`；`fetchedCount` 是抓取原始条数。页面展示/图表统一用 `itemCount`。
- 抓取结果 0 条的启用源视为 `ok:false`（防止解析器失效被静默当成功）。
- **去重**：先做 URL 规范化（去 `utm_*`/`ref` 等跟踪参数、统一小写 host、去末尾斜杠、arXiv 去 `vN`），同 URL 跨源合并为一条，保留规则（`scripts/lib/dedupe.ts` 的 `isPreferredOver`）：
  1. 非累计源优先于累计源（累计型热度不可比）；
  2. 同为非累计源（或同为累计源）时，有 `heat` 的优先；
  3. 都有 `heat` 时取更高者；
  4. 否则 `publishedAt` 较新者优先；仍相同保留先出现者。
  被合并来源写入 `matchedSources`（去重、去自身 `sourceId`、按字典序排序）。
- 归档 `data/YYYY-MM-DD.json`：**每次成功抓取都覆盖写当天归档**（反映当天最新快照）；日期按 **Asia/Shanghai** 计算。
- 全源失败时**不得写入** `latest.json` / 归档，保持上一轮文件不变并非零退出。
- 部分源失败时沿用上一轮该源的 items（source 标 `ok:false, stale:true, error`）。
- `publishedAt` 缺失时前端不渲染时间；不得用 0 代替缺失的热度（`?? 0` 是 bug，用 `null`）。

## data/YYYY-MM-DD.json

每日归档，结构与 `latest.json` 相同，日期为 Asia/Shanghai 当天日期，每次成功运行覆盖写。周榜与信息聚焦的周/月窗口都从归档读取。

## docs/daily/YYYY-MM-DD.md

每日摘要文档，人可读。日期按 **Asia/Shanghai**。外部来源的标题/摘要/URL 拼入前**必须做 Markdown 转义**（防注入/防破坏链接）。

```markdown
# AI 日报 · 2026-12-19

> 共 N 条，来自 M 个源 · 抓取于 2026-12-19 23:17（UTC+8） · 由 ai-daily 自动生成

## 今日概要
（仅当启用 AI 概要且生成成功时出现：2-3 句完整句子的当日全局概要，约 120-220 字，基于各组要点，不得编造）

## 🔥 今日要点
- **[标题](url)** — 摘要（来源：机器之心）

## GitHub 热榜
1. **[标题](url)** +612↑ — 摘要（来源：HelloGitHub）

（每组列 topPerGroup 条；组内按 heatScore 降序→publishedAt 降序，无 heatScore 的按时间；至少标注该组总数与"完整列表见站点"）
```

- 来源写 `label`（不是 `sourceId`）。
- 今日要点取法：每组按其排序取前 2 条，且优先不同源（某组前两条若同源，则第 2 条改为该组下一个不同源的条目）。
- 日报里的条目摘要（`—` 后文本）需截断到约 150 字以内（超长抓取导语不整段贴入），`items[].summary` 保持原样（前端列表自行 clamp，AI 概要防编造上限 60 字）。
- 历史归档中的 `## 厂商官方` 标题不改写；`src/lib/daily-document.ts` 的 `GROUP_ALIASES` 对 `official` 保留「官方动态 / 厂商官方 / 官方」，页面统一显示「官方动态」。

## AI 概要（可选）

环境变量、模型配置与逐条/今日概要的详细行为见 [CONFIG.md](CONFIG.md#ai-概要可选)。对数据契约的影响：

- `summarySource` 取值 `"feed"`（原文摘要）| `"ai"`（AI 生成）| `null`；已有原文摘要的条目不会被覆盖。
- 逐条概要回填 `data/latest.json` 与当天归档（只更新 `summary` / `summarySource`）；缓存写入 `data/ai-cache.json`（`{ [itemId]: summary, overview: { date, text } }`）。
- 「今日概要」只写入 `docs/daily/YYYY-MM-DD.md` 的 `## 今日概要` 节，经 `clampOverviewAtSentenceBoundary(raw, 240)` 按句末标点收束，**绝不从句子中间截断并追加「…」**；生成失败则省略该节。
- 任何失败/超时/解析失败：跳过 AI 部分并保留原文摘要与纯聚合 Markdown，不中断流程；`fetch.yml` 中 `daily` 步骤失败不阻断已抓数据的提交。

## 日报总览卡与摘要回退

- `src/lib/daily-overview.ts` 纯函数为日报页总览卡与首页「今日日报」卡提供同一份摘要：`resolveDailyOverview(doc)` 优先用 `doc.overview`（`source: "overview"`，结尾悬空 `…`/`...` 时退到最近完整分句并补句号）；缺失时 `generateDailyOverview(doc)` 由统计行、分组条数、今日要点确定性拼出 2-3 句（`source: "generated"`，只用文档已有字段、不用省略号、每句以「。」收尾）；`doc.unknown` 或无数据返回 `null`（整卡不渲染）。生成摘要须展示 `DAILY_OVERVIEW_GENERATED_NOTE`（「根据本期分组与要点数据整理」）。
- `buildDailyGroupBreakdown(doc)`：只保留有条目的分组，按条数降序（同数按原顺序），`sharePercent` 四舍五入；`totalCount` 优先于 `entries.length`；`href` 回退 `/group/<groupId>/`。

## 首页周榜

首页「全站热门 Top 10」并列增加周榜（日榜 / 周榜分段切换），数据来自 `data/YYYY-MM-DD.json` 归档，不新增抓取协议或 data 文件。UI 规范见 [DESIGN.md](../DESIGN.md#首页热门榜周榜规范)。

### 数据来源与汇总时机

构建期由 `src/pages/index.astro` frontmatter（Node 侧）调用 `loadWeeklyBoard()`（`src/lib/weekly-archives.ts`，仅服务端），读取 `data/` 下文件名匹配 `^\d{4}-\d{2}-\d{2}\.json$` 的归档，经纯函数 `buildWeeklyBoard` 汇总后作为 `weekly` prop 传给 `TopBoard`（`client:load`）。不修改 `data/latest.json`、归档格式与 `fetch.yml`。

### 窗口与合并

- **窗口**：以归档中最大日期为锚点 `anchorDate`，取 `[anchorDate - (windowDays - 1) 天, anchorDate]` 内的归档（`WEEKLY_WINDOW_DAYS = 7`，按日历日、闭区间，日期计算用 UTC 以免时区漂移）；缺失日期自然跳过；`days` 为实际存在归档的日期升序数组。`days.length < windowDays` 时前端必须如实标注「近 7 天 · 已有 N 天」，不得声称完整 7 天。
- **合并**：同 `url` 跨天合并为一条（URL 在抓取期已规范化）。`daysOn` = 出现过的归档天数（按日期去重）；`scoredDays` = 该 URL 有数值 `heatScore` 的天数；`totalScore` = 各天 `heatScore` 之和（仅 `typeof heatScore === "number"` 才累加，`null` 不当 0 也不计入）；`bestScore` = 各天数值 `heatScore` 最大值，从未计分则 `null`。
- **代表字段**（`id/title/url/sourceId/group/heat/heatLabel/publishedAt/summary/summarySource/matchedSources`）取该 URL 在窗口内**最后一次出现**的归档条目；周榜条目的 `heatScore` 固定为 `null`（周榜不是单日名次分，前端不得把单日 `heatScore` 当周榜分展示）。

### 排序 `compareWeeklyEntries(a, b)`

`scoredDays > 0` 的排在从未计分之前 → `totalScore` 降序 → `daysOn` 降序 → `bestScore` 降序（`null` 最后）→ `publishedAt` 降序（无时间最后）→ `id` 升序。从未计分的条目按 `publishedAt` 降序 → `id` 升序。累计型源（`heatScore = null`）因此不会靠累计数字进入计分排名，但仍在未计分段按时间展示（与日榜对无分条目的处理一致）。

### 候选池、模块与类型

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

## 构建产物 meta.json（刷新检查）

由 `src/pages/meta.json.ts` 在构建期生成（静态端点 `/meta.json`，子路径部署时客户端经 `withBase("/meta.json")` 访问），只含元信息，不含凭据或完整数据：

```jsonc
{
  "generatedAt": "2026-12-19T17:20:07.042Z", // 与 data/latest.json 的 generatedAt 相同
  "itemCount": 466,
  "sourceCount": 27
}
```

- 客户端带 `cache: "no-store"` 与时间戳查询参数请求 `meta.json`，与当前页面内嵌的 `generatedAt` 比较：相同 → 提示「暂无新版本」（顶栏与日报卡短暂提示 3 秒，过期提示条内先显示约 5 秒，随后整条提示隐藏并在下一次定时抓取窗口重新出现，仅当前页面会话）；远端更晚 → 带 `?r=时间戳` 重新加载当前页（localStorage 偏好保留）；请求失败 / 非 2xx → 明确报错并可重试，不静默。
- 纯静态站不提供「服务端重新抓取」；真正更新数据仍由 `fetch.yml`（定时 + `workflow_dispatch`）完成，本地用 `npm run refresh`。刷新交互细节见 [OPERATIONS.md](OPERATIONS.md#刷新与数据更新)。

## 构建期静态端点

- `/search-index.json`：`src/pages/search-index.json.ts` 构建期生成，`buildSearchIndex(feed)` 输出 `{ generatedAt, total, entries[] }`；条目为精简 `SearchEntry`（id/title/url/sourceId/sourceLabel/group/publishedAt，可选 summary≤200 字/summarySource/heat/heatLabel/heatScore/heatMode/matchedSources），仅客户端在 `/search/` 懒加载并模块级缓存，不包含任何凭据。
- `/rss.xml`：RSS 2.0（`application/rss+xml; charset=utf-8`），每日一期一条（最多 30 期，新→旧），`link`/`guid` 为 `/daily/<date>/` 绝对地址，`pubDate` 按东八区当天 00:00 转 RFC 822，描述优先今日概要（先解码 HTML 实体再 XML 转义，≤300 字），`atom:link rel="self"` 指向 `/rss.xml`。
- `/group/<id>/rss.xml`（6 个分组各一份）：RSS 2.0（`application/rss+xml; charset=utf-8`），纯函数在 `src/lib/group-rss.ts`（`buildGroupRssItems` / `buildGroupRssChannel` / `buildGroupRssXml`，常量 `GROUP_RSS_MAX_ITEMS = 30`、`GROUP_RSS_DESCRIPTION_MAX_LENGTH = 300`、`GROUP_RSS_CHANNEL_SUFFIX = "；由 GitHub Actions 定时抓取（可能延迟）"`），端点在 `src/pages/group/[group]/rss.xml.ts`。排序与条目口径：只取该分组条目，按契约 v2 排序（`byRankDesc`：`heatScore` 降序 → `publishedAt` 降序 → `id`）取前 30 条；`title` 还原 HTML 实体并压空白（空则回退 `url`），`link`/`guid` 均为原文 `url`；`description` 为「来源：<label>。」+ 摘要（去实体、压空白、截 300 字），无摘要时只写来源（未知来源回退 `sourceId`）；`pubDate` 取 `publishedAt`，缺失或非法回退 `feed.generatedAt`（再非法回退 Unix 纪元）。频道：`title` = `AI 日报 · <分组 label>`、`link` = 分组页绝对地址、`description` = 分组描述 + `GROUP_RSS_CHANNEL_SUFFIX`、`language` = `zh-CN`、`lastBuildDate` = `generatedAt`（UTC）、`selfUrl` = `/group/<id>/rss.xml`；无 `SITE_URL` 时退回带 `BASE_PATH` 的站内相对路径；分组无条目仍输出合法空频道。分组页 `<head>` 额外输出本组 RSS 的 `<link rel="alternate" type="application/rss+xml" title="AI 日报 · <label> · RSS">`（与总 RSS 并存）。
- `/sources/` 来源状态页（`src/pages/sources.astro`，构建期 SSR、不挂内容岛、无新数据字段）：只读 `data/latest.json` 的 `generatedAt`、`items.length` 与 `sources[]` 既有字段（`id/label/group/site/ok/stale/error/fetchedCount/itemCount/heatMode`），按 `GROUPS` 顺序渲染概览统计（启用来源 / 正常 / 沿用上次 / 失败 / 当前条目）、6 个分组锚点 `#<group.id>` 与每来源行（状态徽标 正常 / 沿用上次 / 失败、官网外链、条目数或「抓取 N → 保留 M 条」/「沿用 M 条」、`heatMode: cumulative` 标「累计型指标 · 不计分」、错误首行截断）；页尾链接 `/about/#about-sources`、`/about/`、`/`。本轮仅把 `/sources/` 加入 `sitemap.xml`，不新增其他端点，也不改变 `latest.json` 契约。
- `/sitemap.xml`：首页（聚焦）、6 个分组、`/daily/`、各期日报、`/sources/`、`/about/`（当前 18 个地址，随日报期数增长）；绝对地址含 `BASE_PATH`；排除 404、`meta.json`、`search-index.json`、`/search/`；`lastmod`：首页 / 6 个分组 / `/sources/` 取 `feed.generatedAt` 的东八区日期，`/daily/` 取最新日报日期，各期日报取日期，`/about/` 不输出 `lastmod`（内容不随抓取变化）。
- `/robots.txt`：`User-agent: *` + `Allow: /`，配置 `SITE_URL` 时附 `Sitemap: <绝对地址>/sitemap.xml`。
- SEO 纯函数（`src/lib/seo.ts` / `xml.ts` / `rss.ts` / `sitemap.ts` / `group-rss.ts`）不依赖 Astro/DOM，可被 `tests/` 直接 import；绝对 URL 规则统一为 `new URL(withBase(path), origin)`，无 `SITE_URL` 时跳过 canonical / og:url / og:image / JSON-LD（RSS 与 sitemap 退回带 base 的相对路径）。JSON-LD 序列化需转义 `<`/`>`/`&` 与 U+2028/U+2029。`src/lib/seo.ts` 的 `buildCollectionPageJsonLd` 为首页与分组页输出 `CollectionPage`（`mainEntity` 为 `ItemList`，最多前 10 条合法 http(s) 条目，空则省略 `mainEntity`；`isPartOf` 指回 `WebSite`）；非 `noindex` 页输出 `<meta name="robots" content="max-image-preview:large">`，`noindex` 页（`/search/`、404）保持 `noindex`。
- `/daily/` 与 `/daily/<最新日期>/` 内容相同，前者 canonical 指向后者；`/search/` canonical 固定为路径不带 `?q=`；`404.html` 输出 `noindex` 且无 canonical/JSON-LD。

## 信息聚焦

首页默认展示信息聚焦榜：同一事件只留 1 条，按源内名次分、多来源共现、持续在榜、首发与时效综合排序。算法纯函数在 `src/lib/focus.ts`（桶文件，re-export `focus-types` / `focus-url` / `focus-tokens` / `focus-cluster` / `focus-score` / `focus-board`），构建期读取在 `src/lib/focus-archives.ts`（`loadFocusBoards`）与共享 `src/lib/archive-files.ts`；测试见 [TESTING.md](TESTING.md)。UI 文案与交互见 [DESIGN.md](../DESIGN.md#信息聚焦)。

### 周期、条数与时间锚点

- `FocusPeriod = daily | weekly | monthly`，`FOCUS_WINDOW_DAYS = 1 / 7 / 30`，`FOCUS_BOARD_SIZE = 8 / 10 / 12`，`MIN_FOCUS_SCORE = 30`，`MAX_RELATED = 8`。
- 窗口为归档日（东八区日历日）闭区间 `[anchor - (windowDays - 1), anchor]`，`anchor` 为最新合法归档日；**时间锚点** `anchorEnd` 取归档 JSON 的 `generatedAt`（可解析时），缺省回退 `anchorDate` 东八区当日 23:59:59.999（`T15:59:59.999Z`）。
- daily 候选：`github / ai-news / papers` 全收；`official / newsletter / cn` 只收 `publishedAt` 可解析、`published <= anchorEnd` 且 `anchorEnd - published <= 48h` 的（未来时间戳丢弃）。weekly / monthly 收窗口内全部归档条目。
- 合法 `anchorDate` 但窗口内无归档时返回空榜（`anchorDate: ""`、`days: []`）。

### 事件簇与去重

- 先按规范化 URL 合并（跨天跨源，含 `matchedSources`）；再对时间相差 ≤3 天（缺时间时要求归档日有交集）、任一 unit 非 `github` 组、且标题相似度 ≥ 0.6 的 unit 做并查集合并（允许同来源与同厂商合并：同厂商官网 + YouTube 同题、同源跨天近重复标题都合 1 条）。
- `matchedSources` 的来源分组由 `sourceGroupById`（`loadFocusBoards` 从 `data/latest.json` 的 `sources[].group` 构造，缺失或坏 JSON 时为空映射）写入 `unit.groups`，并参与机构归一与 `github` 不合并守卫；仅以 `matchedSources` 出现的官方源同样能触发首发分与 `official-first`。
- 分词：ASCII 词 ≥3 去停用词、CJK 连续段 bigram（丢单字段）、数字/版本 token（`\d+(?:\.\d+)*`）；聚类分词前先对标题做 `stripPublisherSuffix`（仅剥离最后一个 ` - ` / ` | ` / ` – ` / ` — ` 分隔符后、尾部命中 28 个出版方白名单（TechCrunch、The Verge、VentureBeat、Ars Technica、Wired、Engadget、ZDNET、Reuters、Bloomberg、The Information、Hacker News、The New York Times、The Wall Street Journal、Financial Times、CNBC、The Guardian、BBC、MIT Technology Review、IEEE Spectrum、InfoQ、36氪、机器之心、量子位、新智元、少数派、虎嗅、极客公园、IT之家）的后缀，剩余正文不足 2 字符则保留原题；不改展示标题）。相似度取三路 Jaccard 最大值（合并集；ASCII 双方 ≥3 词且交集 ≥2；CJK 双方 ≥3 且交集 ≥3）与 containment 的最大值：containment 在合并集上较短侧 ≥ 4 token、交集 ≥ 4 token 且 交集/较短侧 ≥ `CONTAINMENT_THRESHOLD = 0.85` 时生效（阈值在 `titleSimilarity` 内部判定，不被调用方 0.6 放宽）；**极短标题门槛**：任一侧总 token（ascii ∪ cjk 去重）< `MIN_TOKENS_FOR_CLUSTER = 3` 时相似度为 0，不参与聚类；双方数字 token 均非空且无交集（5.6 vs 5.7、GPT-5 vs GPT-5.1）优先直接返回 0；URL 单元内任一条目标题命中即可合并；聚类阈值仍为 0.6。
- **高频词截断**：文档频率阈值 `Math.max(400, floor(units.length × 0.25))`（`MIN_TOKEN_DOCUMENT_FREQUENCY = 400`，`TOKEN_DOCUMENT_FREQUENCY_RATIO = 0.25`）；遍历 posting 直接对 `findRoot` 不同的 unit 对判定并 union，结果确定（两次构建 `deepEqual`）。
- 同厂商 official 源（官网 / YouTube / X / 微博 / B 站）算 1 家机构（`sourceOrgId`），只用于 `sourceCount` / 共现分；`OFFICIAL_VENDOR_BY_SOURCE` 须与 `sources.yaml` 中启用的 `official` 源一一对应（`tests/sources.test.ts` 校验）。
- leader：`heatScore` 降序 → 非 YouTube → 有摘要 → `publishedAt` 降序 → `id` 升序。
- **来源计数与相关报道同源**：`sourceCount = 簇内机构数`（含 leader 机构）；`related: FocusRelated[]` 按机构聚合，每个 `org !== leaderOrg` 一条：有独立 leader 的机构取 `compareRelatedUnits` 最优 unit 的 `{sourceId, orgId, title, url, group}`；仅同链接收录（`matchedSources` / 同 URL 其它 occurrence）的机构填 `{sourceId: 该机构一个非 leader 来源（字典序稳定）, orgId, title: null, url: null, group: null}`；排序有标题/链接的在前、仅同链接的在后；截断 8 条，`relatedTotal = sourceCount − 1`（不截断）。
- 标题尾部**系列名**不剥离（剥离会误并同系列不同期视频，已知边界）；尾部**出版方后缀**仅在聚类分词前按白名单剥离（`stripPublisherSuffix`，不改展示标题）；极短标题（总 token < 3）不参与聚类。7 天归档实测：Opus 5.6 一簇（7 家 / 24 次）、OpenAI Voyager 官网 + YouTube 合 1 条、Gemini Helium 一簇；边界误并示例：`…: Mirendil Office Hours` 与 `…: Modal Office Hours`（Jaccard 恰 0.6）。

### 聚焦分（0–130，确定性、不调 LLM）

- 热度 0–60：单日最高 `heatScore` × 0.6（无分来源记 0，不伪造；累计型源 `heatScore = null` 故记 0）。
- 共现 0–30：`min(30, (机构数 − 1) × 10)`。
- 持续 0–20：周/月 `min(20, (scoredDays − 1) × 4)`，`scoredDays` = 有数值 `heatScore` 的归档天数（不用 `daysOn` 兜底；`daysOn` 仅保留为信息字段）；日榜 0。
- 首发 0–10：簇内同时含 `official` 与任一非 `official` 分组来源（不要求 leader 为官方）。
- 时效 0–10：日/周 `publishedAt` 缺失/不可解析/晚于 `anchorEnd` 记 0，否则 `age ≤ 24h` 满分，再每多 1 天 −3；月榜 0。
- `reasons` 固定顺序：`multi-source / top-of-source / persistent / official-first / fresh`；`fresh` 仅真实时间戳且 `age ≤ 24h` 时出现；`top-of-source` 要求 `maxHeatScore >= 100`。不显示聚焦分数字。

### 配额与排序

- 按 `compareFocusEntries`（`focusScore` 降序 → `publishedAt` 降序（`null` 最后）→ `id` 升序）贪心选取：先 `focusScore ≥ 30` 且每组 ≤3、同 `sourceId` ≤2 → 未满放宽组上限（仍守来源 ≤2、仍要求 ≥30）→ 仍未满放宽来源上限（仍要求 ≥30）。
- 无每组保底；达标不足时榜单如实少于 8 / 10 / 12 条，不补低分条目（日榜可能为空）。最终 `entries` 按分降序。

### 输入校验与边界

- 非法条目（`sourceId` / `title` / `url` / `group` 缺失或非法）被过滤。
- 同 URL 合并与同厂商合并允许跨组；`github` 组不参与标题相似度合并（仓库名相近不合并）。
- 任一侧总 token < 3 的极短标题相似度为 0（不参与标题聚类）；数字冲突优先于 containment；出版方后缀剥离仅影响聚类分词，不改变展示标题。
- 聚类模块常量与纯函数：`src/lib/focus-tokens.ts` 导出 `MIN_TOKENS_FOR_CLUSTER = 3`、`CONTAINMENT_THRESHOLD = 0.85`、`stripPublisherSuffix`、`titleSimilarity`、`tokenizeTitle`、`hasTitleNumberConflict`；`src/lib/focus-cluster.ts` 在构建 unit 标题 token 前调用 `stripPublisherSuffix`，`clusterUnits` 默认阈值 0.6。

## 运维可观测性

工作流的触发、权限、并发、提交逻辑、issue 告警、`diagnose` 与部署后冒烟检查的权威说明见 [OPERATIONS.md](OPERATIONS.md)。与数据相关的口径：`scripts/diagnose.mjs --summary` 输出的 GFM 摘要由纯函数 `buildMarkdownSummary` 生成；`pages.yml` 部署后冒烟检查带 `?smoke=<run_id>` 绕缓存，canonical 缺失只 `warn`，仅首页非 200、`/meta.json` 非 200 或 `generatedAt` 与本次构建值不一致才判失败，整步 `continue-on-error`（只告警、不改部署结论）。
