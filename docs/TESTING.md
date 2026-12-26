# 测试与验收

## 命令

```powershell
npm run typecheck          # tsc --noEmit
npm run test               # node:test 单元测试（tests/*.test.ts）
npm run build              # Astro 构建（验证数据契约与前端兼容）
npm run diagnose           # 数据健康诊断（默认始终退出 0，打印 WARN）
npm run diagnose:strict    # 有 WARN 时退出码 1
node scripts/diagnose.mjs --summary   # 额外输出 Markdown 健康摘要（有 GITHUB_STEP_SUMMARY 时追加写入）
```

`fetch.yml` 在提交前依次跑 `typecheck` / `test` / `build`（用本轮新数据），任一失败则不提交。诊断输出与当前实测状态见 [OPERATIONS.md](OPERATIONS.md#数据健康诊断)。

## 测试清单

**以 `tests/` 实际为准**：当前 **22 个测试文件、226 项用例**（2026-12-26 口径；数量变化历史见 [CHANGELOG.md](CHANGELOG.md)）。以仓库实际文件与 `npm run test` 输出为准。

| 测试文件 | 项数 | 覆盖 |
|---|---|---|
| `date.test.ts` | 6 | Asia/Shanghai 日期/时间、`weekdayLabelFromDate` 星期标签 |
| `heat.test.ts` | 7 | heatScore 名次分、cumulative 源与跨源排序 |
| `markdown.test.ts` | 15 | Markdown 转义、安全链接、摘要与今日概要标点边界裁剪、清洗 |
| `sources.test.ts` | 11 | 源解析辅助、外链提取、关键词边界、源内过滤、`sources.yaml` `site` 校验与官方厂商归一表一致性 |
| `url.test.ts` | 12 | URL 规范化、跨源去重合并（含累计源优先级）与归属贡献计数 |
| `url-parity.test.ts` | 4 | `url-core` 共享内核规则与 scripts / src / focus 三份归一的既定差异 |
| `search.test.ts` | 13 | tokenizeQuery、整词/CJK 匹配、相关性排序、分组筛选、buildSearchIndex、token 匹配缓存上限 |
| `groups.test.ts` | 2 | 6 个分组元数据、`shortLabel` 与 `GROUP_CHIPS` 单一来源 |
| `top-board-payload.test.ts` | 5 | TopBoard 紧凑 payload 编解码、特殊字符、坏数据回退与字段投影 |
| `seo.test.ts` | 15 | buildCanonical、normalize*、stripBasePath、Open Graph、JSON-LD（含 CollectionPage / ItemList）、clampText |
| `feed-output.test.ts` | 7 | escapeXml、xmlDate、rssPubDate、buildRssXml、buildSitemapXml |
| `diagnose-summary.test.ts` | 4 | buildMarkdownSummary：标题、计数、表格转义/截断、无告警 |
| `daily-description.test.ts` | 3 | 日报 meta description 回退顺序与截断 |
| `daily-overview.test.ts` | 19 | 日报总览纯函数：概要清洗、回退、生成摘要与分组拆解 |
| `weekly-board.test.ts` | 16 | 首页周榜：归档日期窗口、跨天合并、排序、每源 cap 与归档读取 |
| `focus-tokens.test.ts` | 13 | 聚类 token 规则：常量、极短标题门槛、containment、数字冲突、`stripPublisherSuffix` 白名单与边界 |
| `focus-clustering.test.ts` | 22 | 信息聚焦聚类：URL 归一与 parity、分词/相似度/数字冲突、机构归一、URL 单元与标题近重复合并（含出版方后缀剥离与极短标题不聚类端到端）、并查集传递闭包、高频 token、`sourceGroupById` 与两次构建确定性 |
| `group-rss.test.ts` | 10 | 分组 RSS 纯函数：分组筛选、排序与 30 条上限、`pubDate` 回退、`description` 口径、频道字段、无 `SITE_URL` 相对地址、空分组与 XML 转义 |
| `http.test.ts` | 13 | 抓取 HTTP 纯函数：默认可识别 UA、`resolveUserAgent` 优先级、`parseRetryAfterMs`、`isRetryableStatus`、`computeRetryDelayMs`、`HttpError.retryAfterMs` |
| `focus-board.test.ts` | 16 | 信息聚焦榜单：五类分值、日界与 generatedAt、48h 过滤、配额（≥30 / 每组 ≤3 / 同源 ≤2 / 放宽顺序）、related 聚合与截断、空窗口与非法条目 |
| `focus-archives.test.ts` | 5 | 信息聚焦归档读取：loadFocusBoards 跳过坏归档、generatedAt 透传、latest.json 来源分组注入、readArchiveFiles 排序/校验与空目录 |
| `refresh-schedule.test.ts` | 8 | 过期提示条恢复时刻估算：常量、UTC 偶数小时 :07 后 5 分钟的窗口与边界 |

### 各文件断言要点

- `date.test.ts`（6 项）：Asia/Shanghai 跨日界与时间格式化；`weekdayLabelFromDate` 按 UTC 解析日历日（跨 `+08:00` 不偏一天）与非法日期返回空串。
- `heat.test.ts`（7 项）：源内名次分、并列按时间、无 `heat` 为 `null` 不占名次、分源排名、跨源排序，以及 `heatMode: cumulative` 源 `heatScore=null` 仍保留 `heat/heatLabel`、累计源条目在跨源排序中按发布时间参与。
- `markdown.test.ts`（15 项）：Markdown 转义、含括号 URL 包裹、非 http(s) 链接只输出纯文本、`toSafeHttpUrl`、`truncateChars`、`truncateAtBoundary` 标点边界截断（约 150 字）、截断后转义仍不超长且不产出脚本、摘要清洗；以及 `clampOverviewAtSentenceBoundary` 今日概要裁剪（未超长原样返回、首尾空白与换行/多空格清洗、空串/纯空白、超长裁到最后一个句末标点且无 `…`、无句末标点时逗号收束补「。」、无任何标点保留整段、句末标点后的右引号保留且不中途截断）。
- `sources.test.ts`（11 项）：alphaXiv URL 解析、Techmeme 外链提取（自站/子域/伪装后缀）、AI 关键词词边界、源内过滤（`maxAgeDays`、`skipUndated` 与关键词组合），`site` 必填与 http(s) 校验（缺 `site` / 非法 `site` 报错、合法 `site` 通过、真实 `sources.yaml` 通过且 64 个源均有合法 `site`），以及 `OFFICIAL_VENDOR_BY_SOURCE` 与 `sources.yaml` 启用 official 源一一对应（防漂移）。
- `url.test.ts`（12 项）：URL 规范化与 arXiv 去版本、item id、非法 URL 丢弃、跨源去重（heat 优先/高者胜/时间新者胜/三方合并）、累计源与正常源同 URL 时正常源为主来源且拿名次分、累计源对累计源按 heat 高者胜且最终 `heatScore=null`、归属贡献计数。
- `search.test.ts`（13 项）：`tokenizeQuery` 小写/去重/空串；ASCII 整词边界（`ai` 不命中 `OpenAI`、`openai` 命中 `OpenAI-compatible` 但不命中 `openaicom`）；CJK 子串；多词 AND；大小写与多余空白；`relevanceScore` 3/2/1 权重与累加；`searchEntries` 排序（标题 > 摘要 > 来源，同分按 `compareByRank`）；分组筛选；空查询默认排序返回全部且不修改入参；`compareByRank` 降序链；`buildSearchIndex`（摘要截断 200、省略空字段、来源 label 回填、`heatMode: cumulative` 保留、`matchedSources` 保留）；`SEARCH_GROUP_CHIPS` 与 `isSearchGroupFilter`；`tokenMatcherCache` 超过 500 条清空后匹配结果不变。
- `groups.test.ts`（2 项）：6 个分组元数据齐全、顺序固定且字段非空；`GROUP_CHIPS` 与 `GROUPS.shortLabel` 一致（TopBoard 与搜索页共用）。
- `url-parity.test.ts`（4 项）：`url-core` 共享规范化内核规则（host 小写、去末尾斜杠、跟踪参数、arXiv 去版本、补 https），以及 scripts / focus / src 三份归一的既定差异（www、hash、query 顺序、YouTube、协议）固定。
- `top-board-payload.test.ts`（5 项）：TopBoard 紧凑 payload 编解码 round-trip、特殊字符与分隔符转义、周榜独有条目与空值、坏 payload 回退、`projectTopBoardItem` 只投影消费字段且不夹带 `matchedSources`。
- `seo.test.ts`（15 项）：`buildCanonical` 子路径拼接与去重、无 origin / 非法 origin / `localhost` 返回 null；`normalizeOrigin`；`normalizeBasePath`；`stripBasePath` 幂等；`buildOpenGraph` 无/有 url、image 的 `twitter:card` 与 `og:image` 尺寸；`serializeJsonLd` 转义 `<` / `>` / `&` / `\u2028` / `\u2029` 且 `JSON.parse` 可还原、标题含 `</script><script>alert(1)</script>` 不出现原始 `</script>`；`buildWebsiteJsonLd` 有/无 `searchUrl`；`buildArticleJsonLd` 的 `isPartOf` / `publisher`；`buildCollectionPageJsonLd` 输出 CollectionPage + ItemList（`position` 从 1 递增、`isPartOf` 指回 WebSite）、空 items 省略 `mainEntity`、跳过非 http(s) / 非法 URL 且 position 连续、最多收录前 10 条合法条目；`clampText` 按码点截断不切坏 emoji。
- `feed-output.test.ts`（7 项）：`escapeXml` 五实体；`xmlDate` 东八区日期与非法值 null；`rssPubDate` 东八区零点和 RFC 822；`rssPubDate` 非法回退 fallback / Unix 纪元；`buildRssXml`（XML 声明、`atom:link`、条目转义、`guid isPermaLink="true"`）；`buildRssXml` 省略可选字段与空条目；`buildSitemapXml`（urlset 命名空间、有/无 lastmod、转义、空列表）。
- `diagnose-summary.test.ts`（4 项）：`buildMarkdownSummary` 标题/总览计数/源状态表/分组表；表格 `|` 与换行转义、超长 error 截断 120 字；warnings 为空显示「无告警」、非空逐条输出并压平换行；缺失 `generatedAt` / 每日 MD / 0 条目不出现 `NaN`（同时验证 import 不触发主流程）。
- `daily-description.test.ts`（3 项）：`buildDailyDescription` 无文档默认描述；今日概要优先（解码实体、压空白、截到 150 字）；无概要时回退条目统计 → 统计行 → 默认描述。
- `daily-overview.test.ts`（19 项）：`sanitizeOverviewText`（空白压缩、已有句末标点保留、结尾 `…`/`...` 退到最近完整分句并补句号、仅省略号返回空串）；`resolveDailyOverview`（`overview` 优先并清洗、缺失/空白/仅省略号回退 `generated`、`unknown`/`null` 文档/无数据返回 `null`）；`generateDailyOverview`（仅规模、仅分组、完整文档的规模/分布/要点句及「」标注、无来源名、只用已有字段、无省略号且每句以「。」结尾）；`buildDailyGroupBreakdown`（count>0 过滤、条数降序与同数稳定、`sharePercent` 四舍五入、`totalCount` 优先、`href`/label/accent 回退）；`DAILY_OVERVIEW_GENERATED_NOTE` 非空。
- `weekly-board.test.ts`（16 项）：`selectWeeklyArchiveDates`（闭区间 7 天含 anchor-6 排 anchor-7、升序去重、跳过非法与不存在的日期、自定义 `windowDays`）；`compareWeeklyEntries`（计分优先、`totalScore`/`daysOn`/`bestScore`/`publishedAt` 降序与 `id` 升序、`null` 时间与分数最后、未计分仅按发布时间与 id）；`buildWeeklyBoard`（空归档、窗口筛选与 `anchorDate`/`days`、同 URL 跨天合并（`daysOn` 按日期去重、`null` 不计分、`totalScore`/`scoredDays`/`bestScore`）、代表字段取最后一次出现且周榜 `heatScore` 恒为 `null`、空白 URL 跳过、重复日期以后出现者为准、未计分条目的排序与保留、单源 cap 12 后再全局排序、`options` 覆盖 `windowDays`/`perSourceCap`）；`loadWeeklyBoard`（临时目录中只读合法归档并跳过坏 JSON / 非法文件名 / 非法日期 / 非数组 `items`、目录不存在或为空返回空周榜）。
- `focus-tokens.test.ts`（13 项）：导出常量 `MIN_TOKENS_FOR_CLUSTER = 3` / `CONTAINMENT_THRESHOLD = 0.85`；containment 在较短侧 ≥ 4 token、交集 ≥ 4 且比例 ≥ 0.85 时生效（方向无关），比例不足 0.85 或较短侧仅 3 token 不抬高；短标题门槛（任一侧总 token < 3 相似度为 0，恰好 3 token 允许比较）；数字冲突 5.6 vs 5.7、GPT-5 vs GPT-5.1 即使满足 containment 也返回 0；`stripPublisherSuffix` 剥离白名单出版方后缀（` - ` / ` | ` / ` – ` / ` — `、大小写不敏感、只剥最后一个分隔符、中间段不剥、非白名单/无空白/剩余正文过短原样返回、28 个出版方全覆盖、中文出版方），以及 `tokenizeTitle` 本身不剥后缀（仅聚类前处理）。
- `focus-clustering.test.ts`（22 项）：`normalizeFocusUrl`（host 小写、去 www/跟踪参数/末尾斜杠/hash、YouTube 归一为 video id、arXiv 去版本号）与 `scripts/lib/url.ts` `normalizeUrl` 的 parity；`tokenizeTitle`（去 URL、ASCII 词 ≥3 去停用词、纯数字不算 ASCII、CJK bigram、数字单独收集）；`titleSimilarity`（三路取最大、版本/数字冲突守卫 5.6 vs 5.7 / 2025 vs 2026 / 5 个 vs 6 个、极短标题不参与聚类、0.6 边界）；`sourceOrgId`（official 按厂商归一，其余回退 `sourceId`）；`selectFocusArchiveDates`（闭区间、升序去重）；同 URL 跨源合并与 `matchedSources` 计入来源/机构、leader 取最高 `heatScore`、`related` 按 org 聚合；Jaccard 0.6 合并 / 0.4 不合并与阈值覆盖；同源同事件与同厂商官网 + YouTube 合并；中英混排、纯 CJK、版本冲突、短标题、URL 单元非 leader 标题命中、github 不合并；跨机构合并 leader 优先非 YouTube；并查集传递闭包；数字冲突 2025 vs 2026、5 个 vs 6 个不合并；> 3 天时间邻近不合并；高频 token（> 200 篇 unit 共享）仍参与合并；`sourceGroupById` 让 `matchedSources` 写入真实分组（首发 +10 / `official-first`）；`matchedSources` 属 github 组时阻止合并；同输入两次构建 `deepEqual`（确定性）；标题尾部出版方后缀（`- TechCrunch` / `| The Verge`）剥离后聚为一簇；极短标题（总 token < 3）不参与聚类、同名不同事件不误并。
- `focus-board.test.ts`（16 项）：五类分值精确构造（github 无时间 60 分仅 `top-of-source`、共现 68、持续分只按 `scoredDays`、首发 30、月榜 30、72h 衰减 34）；daily 过滤 `official` / `newsletter` / `cn` 的未来时间戳与 48h 上界（`github` / `ai-news` / `papers` 保留，未来时间戳的 github 时效 0）；时效边界（24h 10 分、超 24h 7 分、超 48h 4 分、超时 0 分、未来 0 分、无时间 0 分、月榜恒 0）与 `fresh` 条件；`generatedAt` 锚点与缺失/非法回退东八区日界（含 daily 48h 边界与仅锚点归档生效）；首发分按簇内分组判定（leader 非官方也可得、全 official 不得）；`related` 按 org 聚合（同厂商多 unit 取最优）、仅同链接 `null` 占位与 `sourceId` 稳定选取、排序（有标题在前）与截断 8 条但 `relatedTotal` 不截断；weekly 7 天 / monthly 30 天窗口与 anchor 选择、非法 anchor 或窗口内无归档返回空榜；空归档与常量口径；无每组保底、`MIN_FOCUS_SCORE = 30` 边界（30 入选 / 29.4 排除）、达标不足不补、`boardSize: 0`；Pass 2 每组 ≤3；同 `sourceId` 上限 2（Pass 3b 才放宽）；Pass 3a 放宽组上限（仍守同源 ≤2）后再 Pass 3b；最终排序（`focusScore` → `publishedAt` null 最后 → `id`）；非法条目（`sourceId` / `title` / `url` / `group`）被过滤。
- `focus-archives.test.ts`（5 项）：`loadFocusBoards` 只读合法归档并跳过坏 JSON / 非法文件名 / 非法日期 / 非数组 `items`（新分值口径 load-1 70 / load-2 30）；透传顶层 `generatedAt` 作为日界锚点（晚于锚点的 official 不入选）、缺失或非法（非 ISO）回退东八区日界、带时区偏移的 ISO 同样透传；`readArchiveFiles` 按文件名升序读取、跳过非法文件与非对象条目、`generatedAt` 仅接受可解析 ISO 字符串、目录不存在返回空数组；目录不存在或为空时返回三个空榜；从 `latest.json` 的 `sources` 注入 `sourceGroupById` 后月榜排序按新口径变化（坏 JSON 回退为空映射）。
- `group-rss.test.ts`（10 项）：`buildGroupRssItems` 只取该分组条目、按 `heatScore` 降序 → `publishedAt` 降序 → `id` 排序、最多 `GROUP_RSS_MAX_ITEMS = 30` 条、`pubDate` 取 `publishedAt`（缺失/非法回退 `generatedAt`，再非法回退 Unix 纪元）、`description` 为「来源：<label>。」+ 摘要（去实体、压空白、截 300 字；无摘要只写来源；未知来源回退 id）、标题还原实体并压空白且 `link`/`guid` 为原文地址；`buildGroupRssChannel` 的标题 / 分组页链接 / 说明后缀 / `language: zh-CN` / `lastBuildDate` / `selfUrl`，无 `SITE_URL` 退回带 base 的站内相对地址；`buildGroupRssXml` 空分组仍输出合法空频道、有条目时做 XML 转义。
- `http.test.ts`（13 项）：`DEFAULT_USER_AGENT` 为可识别 UA（含项目地址、非浏览器 UA）；`resolveUserAgent` 优先级（显式参数 > 环境变量 `FETCH_USER_AGENT`（trim 非空）> 默认，空白回退默认）；`parseRetryAfterMs` 秒数 / 小数秒 / 0 / 未来 HTTP-date / 过去日期返回 0 / 空值与非法值与负数返回 null / 超大值 clamp 到 `MAX_RETRY_AFTER_MS`；`isRetryableStatus` 只重试 408 / 429 / 5xx，其余 4xx（400/401/403/404 等）不重试；`computeRetryDelayMs` 优先使用合法 `Retry-After`（含 0）并受上限约束，否则按 `RETRY_BASE_DELAY_MS * attempt + [0, RETRY_JITTER_MS]` 线性退避且不超上限；`HttpError` 携带 `status` / `url` / `retryAfterMs`（可省略为 `null`）。
- `refresh-schedule.test.ts`（8 项）：常量（cron 分钟 7、间隔 2 小时、结算估算 5 分钟）；`nextRefreshWindowAt` 在偶数小时窗口内返回当小时 `:12`、恰好等于窗口时刻顺延到下一个偶数小时、奇数小时返回下一个偶数小时窗口、跨 UTC 日界（23:50Z → 次日 00:12Z）与午夜整点（00:00Z → 00:12Z）、真实数据时刻（2026-12-26T04:58:52Z → 06:12Z）；返回值始终严格大于入参且是 UTC 偶数小时的第 12 分钟整。

## 测试约定

- 测试直接 import 纯函数模块（`src/lib/*`、`scripts/lib/*`、`scripts/diagnose.mjs` 的导出函数），不启动 Astro 运行时、不发真实网络请求（`http.test.ts` 只测 UA 解析、`Retry-After` 解析、可重试判定与退避计算等纯函数，不实际发起抓取）。
- `scripts/diagnose.mjs` 导出 `buildMarkdownSummary` 并保留 `resolve(process.argv[1]) === fileURLToPath(import.meta.url)` 主模块守卫（import 不触发主流程）。
- 构建期读取器（`loadWeeklyBoard`、`loadFocusBoards`、`readArchiveFiles`）的测试用临时目录构造归档，覆盖坏 JSON / 非法文件名 / 非法日期 / 缺失目录。
- 涉及 `sources.yaml` 的测试读取真实文件（校验 64 个源都有合法 `site`），改 `sources.yaml` 后必须跑 `npm run test`。

## 手工验收清单

以下检查不依赖自动化测试，改动前端或工作流后按需执行：

- [ ] 路由：`/`、6 个分组页、`/daily/`、各期 `/daily/YYYY-MM-DD/`、`/search/`、`/about/`、`/sources/`、`/rss.xml`、6 个 `/group/<id>/rss.xml`、`/sitemap.xml`、`/robots.txt`、`/meta.json`、`/search-index.json`、`404`。
- [ ] 来源状态页 `/sources/`：概览五项统计与 `latest.json` 一致、6 个分组锚点 `#<group.id>` 可跳转、状态徽标（正常 / 沿用上次 / 失败）、来源官网外链、`heatMode: cumulative` 标「累计型指标 · 不计分」、错误首行显示；页尾链接到 `/about/#about-sources`、`/about/` 与 `/`；页脚「来源状态」、失败来源卡「查看全部来源状态 →」、分组页头部入口可用。
- [ ] 分组页头部：条目数 / 来源数徽标、「本组 RSS」→ `/group/<id>/rss.xml`、「来源状态」→ `/sources/#<id>`（新窗口 + 可访问名提示）；`<head>` 同时有总 RSS 与分组 RSS 的 `alternate` 链接。
- [ ] SEO：非 `noindex` 页输出 `max-image-preview:large`（`/search/` 与 404 保持 `noindex`）；首页与分组页 JSON-LD 含 CollectionPage + ItemList（最多前 10 条合法 http(s) 条目）；`sitemap.xml` 含 `/sources/`（有 `lastmod`）、`/about/` 无 `lastmod`，当前共 18 个地址。
- [ ] 1440 / 390 两档宽度 × 深 / 浅两套主题：无横向溢出、0 console error、0 失败请求。
- [ ] 外链均带 `target="_blank" rel="noopener noreferrer"`、无嵌套 `<a>`、无空 `href`；站内页面链接新标签页打开、页内锚点同页跳转（见 [DESIGN.md](../DESIGN.md)）。
- [ ] 子路径构建：`BASE_PATH=/ai-daily` + `SITE_URL` 下资源路径带前缀，canonical / og:url / JSON-LD 为绝对地址；不配置 `SITE_URL` 时不输出 localhost 或占位域名。
- [ ] 刷新三路径：暂无新版本 / 发现新版本 `?r=` 重载 / 请求失败重试；过期提示条点「立即刷新」→ 反馈约 5 秒后整条隐藏 → 下一次抓取窗口自动重新出现（仅当前页面会话，刷新页面恢复显示）；信息源筛选（6 组独立折叠、恢复全部、隐藏源只影响全站热门与分组列表）；深 / 浅色切换；搜索 `?q=` / `?group=` 地址栏还原；日报上一期/下一期与回到顶部。
- [ ] 可访问性：首个可聚焦元素是 skip link；DOM 首个 heading 为页面 H1；图标链接有可访问名称；`aria-busy` / `aria-current` / `role="status" aria-live="polite"` 到位；`prefers-reduced-motion: reduce` 下关闭过渡与平滑滚动。
