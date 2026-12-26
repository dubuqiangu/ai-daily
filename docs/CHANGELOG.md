# 更新日志（第 1–20 轮）

> 本文件保留历史迭代记录、旧数据快照、测试数量变化与改名历史。**现行规范与事实**以 [README](../README.md)、[DESIGN.md](../DESIGN.md)、[contract.md](contract.md)、[CONFIG.md](CONFIG.md)、[OPERATIONS.md](OPERATIONS.md)、[TESTING.md](TESTING.md) 为准；本文件中的数字与描述是当时口径，已过时的内容不再回改。

## 第 1–3 轮（2026-12-19：起步）

- 搭建抓取脚本与 Astro 静态站、数据契约 v2、信息源配置；首期日报 `docs/daily/2026-12-19.md`（354 条 / 20 源）。
- 信息源调研：两轮调研核验 70+ 站点、淘汰 18 个（原始记录见 [CONFIG.md](CONFIG.md#调研清单覆盖审计2026-12-20)）。
- 说明：第 1–3 轮的逐轮细节未在现行文档中保留，此处只记录可核实的事实。

## 第 4 轮（2026-12-20：界面修复）

- **分组页宽度修复**：`Layout` 的 `body` 为 `flex min-h-dvh flex-col`，外层页面容器此前缺 `w-full` 导致 Newsletter 等分组页在宽屏下变窄；首页、当时 5 个分组页、日报页外层容器均补 `w-full`，1440 宽度下 5 个分组页 `main` 宽度一致（均 992px），虚拟列表保留（Newsletter 173 条）。
- **按钮/链接自审**：`SourceCredibility` 展开后摘要文字切换为「收起完整说明」；分组卡片「查看全部 N 条」常显；`DailyDigestCard` 要点标题直达原文、来源可点官网、移动端可见「查看完整日报」；日报速览分组条统一可点跳 `/group/{id}/`；`FailedSources` 源名可点官网 + 真实按钮「打开信息源筛选 →」；`UsageTips` 去掉「左侧」表述并提刷新；`FeedList` 无热度组禁用「热度优先」并说明原因、「恢复全部」改文字按钮、补空状态提示；`HeatChart` 标题与来源外链；全站补全多处 `focus-visible`。

## 第 5 轮（2026-12-20：按 DESIGN.md 重设计）

- **token 重写**：`src/styles/global.css` 由 oklch 换成 DESIGN.md 十六进制色板，新增 `--surface-1..4`、`--hairline` / `--hairline-strong` / `--hairline-tertiary`、`--ink-secondary` / `--ink-tertiary`、`--accent` / `--accent-hover` / `--accent-pressed` / `--on-accent`、`--warning` / `--danger`、`--edge-highlight`，并在 `@theme inline` 暴露为 Tailwind 颜色；`--font-display` 统一指向无衬线栈。
- **清理旧装饰**：移除 `body::before` 径向渐晕、`Noto Serif SC` 展示衬线引用与 `font-display` 粗体标题、`bg-card/60` 类半透明叠层、卡片投影与 `backdrop-blur`；仅保留 TopBoard/列表热度条的 `from-heat/70 to-heat/10` 单色渐隐（DESIGN.md 允许）。
- **组件落地**：`ui/button`（四变体）、`ui/badge`（新增 `ai` 变体）、`ui/switch`、`Layout` / `Header`（56px 顶栏）、`Sidebar` / `OverviewRail` / `FeedList` / `ItemRow` / `SourcePanel` / `TopBoard`、`DailyPage` / `DailyEntryRow`、`HeatChart`；`data.ts` 的 `GROUPS` 与 `SOURCE_COLORS` 降为低饱和辅助色。
- **字号阶梯**：首页 `h1` 24px / 600 / -0.5px；日报 `h1` 桌面 32px / 600 / -0.8px（移动端 26px / -0.5px）；卡片标题 15–18px；正文 14 / 15px；眉题 12px / 500 / 0.4px 大写。
- **零回归**：第 4 轮的刷新三路径、信息源筛选（当时 **5 组独立折叠** / 恢复全部 / `scopeHint` / 移动端 `<details>`）、全部来源官网外链、TopBoard 分组筛选、虚拟列表（Newsletter 173 条）、`BASE_PATH` 子路径、深 / 浅色切换全部保留。
- **QA**：9 条路由 × 1440 / 390 × 深 / 浅共 36 组全部 200、0 console error、0 失败请求、无横向溢出；5 个分组页 `main` 宽 992px@1440 / 358px@390；`npm run typecheck` 0 / `npm run test` 41/41 / `npm run diagnose:strict` 0 / `npm run build` 0（含 `BASE_PATH=/ai-daily` 子路径构建）。

## 第 6 轮（2026-12-20：小白视角交互审计与修复）

- **sticky 头部**：原来顶栏与数据过期提示条都包在 sticky `<header>` 内（桌面 106px、390px 移动端 205px），滚动时侧栏/右栏顶部被遮 26px；改为 sticky 只保留 56px 顶栏 + 移动端横滑分组导航（≈105px），`FreshnessNotice` 移到 `<header>` 之外随页面滚走。
- **可访问性**：`Layout.astro` 首位新增 skip link（`href="#main-content"`）；三个 `<main>` 加 `id="main-content" tabindex="-1"`；侧栏「按分组浏览」`<h2>` → `<p>`、`SourcePanel` 包裹展开按钮的 `<h2>` → `<div>`（9 条路由 DOM 首个 heading 均为页面 H1）；Header logo 链接补 `aria-label="AI 日报 · 返回总览"`（**旧值**，现为「AI 日报 · 返回聚焦首页（新窗口）」）；`FeedList` 搜索框加 `aria-label="搜索标题或摘要"`；刷新按钮加 `aria-busy`。
- **列表反馈与空态**：`FeedList` 增加 `role="status" aria-live="polite"` 的「显示 N / 共 M 条…」与「清空筛选」；无结果空态按原因给按钮；`Segmented` 分段按钮改为 `h-10 sm:h-8`（移动 40px / 桌面 32px）。
- **日报页**：`DailyPage` 底部新增与顶部同款的「上一期 / 下一期」镜像导航与「回到顶部」。
- **动效**：`src/styles/global.css` 新增 `@media (prefers-reduced-motion: reduce)` 与 `.skip-link` 样式。
- **验证**：`npm run typecheck` 0 / `npm run test` 41/41 / `npm run build` 0（9 页）；9 路由 × 1440 / 390 × 深 / 浅共 36 组全 200，0 console error / pageerror / 失败请求，横向溢出 0，嵌套 `<a>` / 空 href / 外链缺 `_blank` 或 `rel` 均 0，`box-shadow` 0；实测搜索 `OpenAI` 显示 22/173、`the` 显示 95/173（当时 Newsletter 173 条口径）。

## 第 7 轮（2026-12-20：搜索、SEO 与运维工作流）

- **搜索页 `/search/`**：新增 `src/pages/search.astro`、静态索引端点 `/search-index.json` 与 `src/components/search/*` 搜索岛；Header 顶栏新增搜索图标，侧栏与移动端导航加「搜索」，页脚加「RSS 订阅」；检索逻辑集中在 `src/lib/search.ts`。
- **SEO / 订阅 / 404**：`Layout.astro` 输出 canonical、RSS alternate、Open Graph / Twitter、JSON-LD，`noindex` 用于 404；新增 `/rss.xml`、`/sitemap.xml`、`/robots.txt` 构建期端点与 `src/lib/{seo,xml,rss,sitemap}.ts`；新增 `public/og-image.png`（1200×630）。
- **运维工作流**：`fetch.yml` 新增 `issues: write`、`timeout-minutes: 15`、`Diagnose data`、失败告警 issue 与成功关闭步骤；`pages.yml` 新增 `workflow_run`、`timeout-minutes`、数据新鲜度检查、导出 `generatedAt`、部署后冒烟检查。
- **测试**：新增 5 个测试文件（`search` / `seo` / `feed-output` / `diagnose-summary` / `daily-description`），测试文件总数 10、用例 78 项；`scripts/diagnose.mjs` 导出 `buildMarkdownSummary` 并保留主模块守卫。

## 第 8 轮（2026-12-20：质感与工艺规范）

- DESIGN.md 新增「质感与工艺规范」：按「editorial intelligence terminal」方向重做视觉工艺，新增 `--panel-highlight` 等 token、`panel` / `panel-inset` / `grid-bg` / `brand-mark` / `kicker` / `reveal` / `bar-grow` utility、`panel-hover` 取代 `hover-lift`、`body::before` 颗粒噪点；删除 `--accent-glow`、`--canvas-glow`；中文标题不使用负字距；图表改为服务端直出的纯 CSS 条形图（不再 import recharts，客户端零 JS）。

## 第 9 轮（2026-12-20：本期总览卡规范）

- 日报页顶部新增「本期总览」卡（`DailyOverviewCard.astro` + `src/lib/daily-overview.ts`），首页「今日日报」卡共用同一份摘要与说明文案；卡内刷新按钮 `OverviewRefreshButton.tsx`。
- 测试：`markdown.test.ts` 新增 7 项 `clampOverviewAtSentenceBoundary` 用例；新增 `daily-overview.test.ts` 19 项（累计 104 项）。

## 第 10 轮（2026-12-20：首页热门榜周榜规范）

- 首页「全站热门 Top 10」扩展为日榜 / 周榜双周期（`BoardPeriodSwitch` + `buildWeeklyBoard` + `loadWeeklyBoard`），新增 `src/lib/weekly-board.ts` 与 `src/lib/weekly-archives.ts`；不新增页面或卡片。
- 当时热榜说明行末尾写「Newsletter 与中文源暂未提供排名分」（第 11 轮补全、第 12 轮加入官方组、第 14 轮改名）。
- 测试：新增 `weekly-board.test.ts` 16 项（累计 120 项）。

## 第 11 轮（2026-12-20：产品与营销规范）

- 首屏定位重写：眉题「每日情报」→「AI 日报 · 每 2 小时更新」；H1 改为「今日 AI 与开源热点」；副标题改为「跨 N 个来源聚合的 M 条内容 · 按分组看全部，点开直达原文」；`SITE_DESCRIPTION` / `CHANNEL_DESCRIPTION` 统一。
- 「怎么用」全宽度可见（`UsageTips variant="list"` + `<xl` 折叠区）；日报页与首页「今日日报」卡新增传播行（`复制本期链接` / `分享` / `RSS 订阅`）；热榜说明行补全计分范围；新增纯静态信任页 `/about/` 与页脚「关于本站」「GitHub 开源仓库」链接。
- SEO 卫生：`/search/` 输出 `noindex` 并从 `sitemap.xml` 移除，加入 `/about/`（当时总数为 **10 个地址**，第 12 轮后为 11 个，现已随日报期数增长到 17 个）。
- 禁用词口径：站点可见文案禁用「实时、全网、最全、AI 摘要、每天 0 点发布」；不造订阅数 / 读者数。本轮未新增测试文件。

## 第 12 轮（2026-12-25：官方动态源与分组）

- 新增分组 `official`（当时展示名 **「厂商官方」**，第 14 轮改名「官方动态」），顺序在 `ai-news` 之后、`papers` 之前。
- `sources.yaml` 新增过滤预设 `official-recent`（`maxAgeDays: 30`）；`official` 组共 34 条：31 个启用源（17 个官网博客 RSS + 14 个官方 YouTube 频道 Atom RSS）+ 3 个未启用社交源（`x-openai`、`weibo-moonshot`、`bili-moonshot`）。总源数 30 → 64（启用 58 / 未启用 6）。
- 热榜说明行（`DAILY_HEAT_NOTE` / `WEEKLY_HEAT_NOTE`）与 `/about/`「已知不足」写明三组（Newsletter、中文源、官方动态）暂无排名分；`sitemap.xml` 当时为 11 个地址。
- 2026-12-25 官方源与社交账号调研落地（记录见 [CONFIG.md](CONFIG.md#官方源与社交账号调研2026-12-25)）。

## 第 13 轮（2026-12-25：站内链接新标签页）

- 起因：用户在「官方动态」（时称「厂商官方」）偶发遇到条目标题在当前页打开；核查定位为 Tampermonkey 脚本「网页加速器」（uid `51fe3af3`）改写 `target`，详见 [OPERATIONS.md](OPERATIONS.md#条目标题偶发在当前页打开tampermonkey-用户脚本)。
- 规则：所有站内页面 `<a>`（`href` 来自 `withBase(...)`）带 `target="_blank" rel="noopener noreferrer"`，可访问名含「新窗口」；页内锚点与站外链接保持不变；不新增可见文字/图标、JS、依赖或 localStorage 键。当时共 30 处源码位置。

## 第 14 轮（2026-12-25：分组改名「官方动态」）

- `official` 的展示名由「厂商官方」改为「官方动态」，涉及 `GROUPS.label`、`GROUP_TITLES.official`、`SITE_DESCRIPTION` / `CHANNEL_DESCRIPTION`、`/search/` description、`/about/` 文案、`TopBoard` 说明行、README 与 `sources.yaml` 分组注释。
- 不改 `group: "official"` id、顺序、颜色、description「AI 公司官网与官方账号的一手发布」与短 chip「官方」；历史归档 `docs/daily/*.md` 的 `## 厂商官方` 不改写，`GROUP_ALIASES` 保留「官方动态 / 厂商官方 / 官方」兼容，日报页统一显示「官方动态」。

## 第 15 轮（2026-12-25：信息聚焦）

- 首页默认聚焦优先：`index.astro` 在 masthead 后、`DailyDigestCard` 前渲染 `FocusBoard`；`Header` 首项「总览」→「聚焦」；404 / 日报面包屑 / 搜索页 noscript 回退 / `FeedList` 空态的「总览」同步改为「聚焦」。
- 新增 `src/lib/focus.ts` 纯函数与 `src/lib/focus-archives.ts` 构建期读取器；聚焦分五类、配额、related 聚合、UI 文案与空态。
- 测试：新增 `focus.test.ts` 23 项（累计 143 项）。

## 第 16 轮（2026-12-26：信息聚焦按审查修订）

- `src/lib/focus.ts` 拆为桶文件 + `focus-types` / `focus-url` / `focus-tokens` / `focus-cluster` / `focus-score` / `focus-board` 子模块；`src/lib/archive-files.ts` 与 `weekly-archives.ts` 共用。
- 规则修订（A1–A8）：时间锚点 `anchorEnd` 取归档 `generatedAt`；daily 对 `official / newsletter / cn` 增加未来时间戳与 48h 上界过滤；持续分只按 `scoredDays`（不再用 `daysOn` 兜底）；首发分按簇内分组判定（不要求 leader 为官方）；`related` 按机构聚合且 `relatedTotal = sourceCount − 1`；高频词阈值改为 `max(400, floor(units × 0.25))`；取消每组保底（`MIN_FOCUS_SCORE = 30`，不足不补）。
- 测试：旧 `focus.test.ts` 拆入 `focus-clustering.test.ts` 18 项 / `focus-board.test.ts` 16 项 / `focus-archives.test.ts` 4 项；测试文件 15 个、用例 **158 项**。

## 第 17 轮（2026-12-26：全项目审计修复与文档重构）

- **首页星期修正**：`index.astro` 原先用 `T00:00:00+08:00` 再 `getUTCDay()` 恒取到前一天；抽 `weekdayLabelFromDate`（UTC 零点解析）并补测试。
- **`matchedSources` 分组修正**：`BuildFocusBoardOptions.sourceGroupById` 由 `loadFocusBoards` 从 `latest.json` 的 `sources[].group` 构造；`matchedSources` 也写入 `unit.groups` 并参与机构归一与 github 不合并守卫（修复官方源仅以 `matchedSources` 出现时丢首发分/`official-first`，以及月榜排序偏差）。
- **官方厂商表对齐**：`OFFICIAL_VENDOR_BY_SOURCE` 补全 11 个启用 official 源、移除 3 个禁用源，新增与 `sources.yaml` 的一致性测试。
- **首页体积**：`TopBoard` 改 `client:visible`，新增 `src/lib/top-board-payload.ts` 紧凑 payload 编解码；`dist/index.html` 1,358,518 B → 710,166 B（−47.7%），TopBoard props −79.8%；`npm uninstall recharts`（HeatChart 已纯 CSS）。
- **清理**：删除 `focus-score.ts` 重复的 Pass 3a；三份 URL 归一收拢到共享 `src/lib/url-core.ts` 并固定差异；`tokenMatcherCache` 上限 500；分组元数据抽到 `src/lib/groups.ts`（含 `shortLabel`）；`useFeedRefresh` 改模块级 store 共享刷新状态；`about.astro` 注释 5 → 6 分组。
- **测试**：新增 `groups.test.ts`（2）、`top-board-payload.test.ts`（5）、`url-parity.test.ts`（4）；`date.test.ts` +2、`sources.test.ts` +1、`search.test.ts` +1、`focus-clustering.test.ts` +2、`focus-archives.test.ts` +1；共 18 文件 **176 项**。
- **文档重构**：README 精简为入口，拆出 CONFIG / OPERATIONS / TESTING / CHANGELOG；DESIGN 与 contract 只留现行规范；修复事实错误与新手命令（见下节）。

## 文档重构（2026-12-26）

- README 精简为入口页（定位、快速开始、常用命令、配置/部署/运维指引、当前数据摘要、已知限制、目录结构），拆出 `docs/CONFIG.md`、`docs/OPERATIONS.md`、`docs/TESTING.md` 与本文件。
- `docs/contract.md` 去掉内部协作术语，把信息聚焦规则拆成子标题与列表；Tampermonkey 排障细节移到 `docs/OPERATIONS.md`；补去重规则「都有 `heat` 时取更高者」与累计型源在信息聚焦榜的口径。
- `DESIGN.md` 只保留现行规范（第 6–16 轮中仍生效的规则归入对应主题节，历史过程与旧计数移入本文件），修正 `Accemt` → `Accent`、「内部 5 组独立折叠」→ 6 组、sitemap 地址数不再硬编码。
- README / DESIGN / contract 同步修正：当前数据快照改为 8 期（最新 `2026-12-26` 804 条 / 58 源，前一日 `2026-12-25` 809 条 / 58 源，`summarySource === "ai"` 0 条）；热榜说明行补齐「官方动态」；冒烟检查描述改为准确口径（canonical 缺失只 `warn`，仅首页非 200、`/meta.json` 非 200 或 `generatedAt` 不一致才失败，整步 `continue-on-error`）；`diagnose:strict` 当前实测（`import-ai` HTTP 403 stale → 退出 1；普通 `diagnose` 退出 0）；技术栈移除 Recharts；术语统一「AI 概要」（字段名保留）。
- `sources.yaml` 仅改注释：`group` 列表补 `official`；`heatMode: cumulative` 注释补清楚信息聚焦榜仍可因共现/首发/时效入选（热度分记 0）。`.env.example` 顶部补复制命令与启用 AI 概要说明。

## 历史数据快照（只读存档，勿作当前口径）

| 日期 | 条目 | 源数 | 备注 |
|---|---|---|---|
| 2026-12-19 | 354 | 20 | 首期日报 |
| 2026-12-20 | 473 | 27 | 27/27 全部 `ok`；源 `itemCount` 合计 546；arXiv 主来源 0 条但归属贡献 30 条（全部与 Cool Papers 合并）；`hellogithub` 20 → 5；`aiguanchao` 50 → 15；`hacker-news` 加 `hitsPerPage=50` 抓 30 条但过滤后仍 6 条；`diagnose:strict` 当时退出 0 |
| 2026-12-21 | 474 | 27 | |
| 2026-12-22 | 465 | 27 | |
| 2026-12-23 | 444 | 27 | |
| 2026-12-24 | 459 | 27 | |
| 2026-12-25 | 809 | 58 | 官方 31 源上线后首个满量快照 |
| 2026-12-26 | 804 | 58 | 第 19 轮口径：`import-ai` HTTP 403 标 `stale`；`summarySource === "ai"` 0 条。第 20 轮同日重抓为 792 条 / 58 源（45 正常、13 沿用上次 = 12 个 `yt-*` 503 + `import-ai` 403、0 失败），见第 20 轮条目 |

## 历史计数与旧值（已过时，勿引用）

- **sitemap 地址数**：第 11 轮 10 个 → 第 12 轮后 11 个 → 第 19 轮 17 个 → 第 20 轮 18 个（首页 + 6 分组 + `/daily/` + 8 期日报 + `/sources/` + `/about/`），随日报期数增长。
- **测试数量**：第 5 / 6 轮 41 项（9 文件）→ 第 7 轮 10 文件 78 项 → 第 9 轮 104 项（`markdown.test.ts` +7、`daily-overview.test.ts` +19）→ 第 10 轮 120 项（`weekly-board.test.ts` +16）→ 第 15 轮 143 项（`focus.test.ts` +23）→ 第 16 轮 158 项（15 文件；`focus.test.ts` 拆为 18 / 16 / 4）→ 第 17 轮 176 项（18 文件；新增 `groups` / `top-board-payload` / `url-parity` 等）→ 第 19 轮 184 项（19 文件；新增 `refresh-schedule.test.ts`）→ 第 20 轮 226 项（22 文件；新增 `focus-tokens` 13 / `group-rss` 10 / `http` 13，`focus-clustering` 20 → 22、`seo` 11 → 15）。
- **旧测试计数/旧快照**：README 曾写「最新一期 2026-12-20（473 条 / 27 源）」「`diagnose:strict` 2026-12-20 实测退出 0」；DESIGN 曾写 sitemap「总数仍为 10 个地址」；界面修复记录中的「5 组独立折叠 / 5 个分组页」「Newsletter 173 条」均为当时快照。
- **旧 aria-label / 导航文案**：Header logo `aria-label="AI 日报 · 返回总览"`（第 6 轮）→ 现「AI 日报 · 返回聚焦首页（新窗口）」；导航首项「总览」→「聚焦」（第 15 轮）；眉题「每日情报」→「AI 日报 · 每 2 小时更新」（第 11 轮）。
- **旧热榜说明行**：第 10 轮为「Newsletter 与中文源暂未提供排名分…」；第 11 轮补全为「Newsletter、中文源与官方动态…」（第 12 轮加入官方组、第 14 轮改名）。
- **旧界面修复记录（第 4–7 轮）**：已按轮次整理在上方各节，现行行为以 DESIGN.md 与源码为准。

## 改名历史（汇总）

| 旧 | 新 | 轮次 | 范围 |
|---|---|---|---|
| 「每日情报」（眉题） | 「AI 日报 · 每 2 小时更新」 | 第 11 轮 | 首页眉题、页脚频率口径 |
| 「AI 日报 · 每 2 小时更新」（眉题 / 频率文案） | 「AI 日报 · 定时更新」 | 第 18 轮 | 首页眉题、页脚、Layout imageAlt、about / UsageTips / SourceCredibility / FreshnessNotice / RefreshButton / OverviewRefreshButton 等频率表述统一为「定时更新（可能延迟）」 |
| 「厂商官方」（分组展示名） | 「官方动态」 | 第 14 轮 | 分组 label、日报标题、`SITE_DESCRIPTION` / `CHANNEL_DESCRIPTION`、`/search/` description、`/about/`、热榜说明行、README、`sources.yaml` 注释；id 仍 `official`，短 chip 仍「官方」 |
| 「总览」（导航首项 / 面包屑 / 空态） | 「聚焦」 | 第 15 轮 | Header、404、日报面包屑、搜索页 noscript、`FeedList` 空态 |
| 「AI 摘要」（站点可见文案） | 「AI 概要」 | 第 11 轮起禁词；2026-12-26 文档统一 | 可见文案用「AI 概要」；字段 `ENABLE_AI_SUMMARY`、`summarySource === "ai"` 保留原名 |

## 第 18 轮（2026-12-26：数据新鲜度文案与定时触发可靠性）

- **诚实口径**：全站更新频率文案由「每 2 小时更新 / 自动更新」改为「定时更新（可能延迟）」或「GitHub Actions 定时抓取（可能延迟）」，不承诺固定间隔；页面始终显示实际抓取时间（`generatedAt`）。涉及 `index.astro` 眉题、`Layout.astro` imageAlt / 页脚、`FreshnessNotice`、`RefreshButton`、`OverviewRefreshButton`、`SourceCredibility.astro`、`UsageTips.astro`、`about.astro`。
- **刷新反馈准确**：`refresh.ts` 移除 `latest` 状态 3 秒自动回落（删 `LATEST_FEEDBACK_MS` / `latestTimerId`）；`latest` 保持到下次检查或页面重载，由各入口决定展示时长——`FreshnessNotice` 过期提示条内反馈「站点暂无新版本（最近一次抓取为 …），定时任务可能延迟，稍后再试」保留不自动消失；顶栏 `RefreshButton` 与日报卡 `OverviewRefreshButton` 用本地 state + `useEffect` 显示「暂无新版本」3 秒后回落。
- **定时触发**：`fetch.yml` cron 由 `0 */2 * * *` 改为 `7 */2 * * *`（错开整点，降低碰撞概率）；注释说明 GitHub Actions `schedule` 为尽力而为（高峰时可能延迟或跳过），并说明保留默认 `queue: single` 合并排队触发是有意为之（抓取幂等）。
- **文档**：README 顶部与部署章节增加在线站点链接 `https://dubuqiangu.github.io/ai-daily/`，自动化与已知限制改为诚实口径；`docs/OPERATIONS.md` 新增「定时触发为什么不准时」小节（实测每天约 4 次 / 间隔 4–8h、`workflow_dispatch` 手动补跑、可选外部调度与 60 天无活动禁用 schedule 的注意事项、官方文档链接），并同步刷新与过期提示说明；`DESIGN.md`、`docs/contract.md`、`docs/TESTING.md` 同步「暂无新版本」与频率口径。
- **测试数量**：未新增测试，保持 18 文件 / 176 项。

## 第 19 轮（2026-12-26：过期提示条确认后休眠）

- **估算下一次抓取窗口**：新增 `src/lib/refresh-schedule.ts`（纯函数、无 DOM / React 依赖），导出 `FETCH_CRON_MINUTE = 7`、`FETCH_CRON_STEP_HOURS = 2`、`FETCH_SETTLE_MS = 5 分钟` 与 `nextRefreshWindowAt(nowMs)`，按 `fetch.yml` 的 cron `7 */2 * * *` 估算下一次「可能已发布新数据」的时刻（下一个 UTC 偶数小时的 `:07` 后 5 分钟，即该偶数小时的第 12 分钟整）；文件头注明 schedule 尽力而为、仅用于估算提示条恢复时间。
- **过期提示条确认后休眠**：`FreshnessNotice` 在手动检查确认暂无新版本（`status === "latest"`）后，反馈「站点暂无新版本（最近一次抓取为 …），定时任务可能延迟，稍后再试」先保留约 5 秒（`LATEST_FEEDBACK_VISIBLE_MS`），随后整条提示隐藏（本地 `snoozed` state）；同时按 `nextRefreshWindowAt` 计算等待时间，到下一次定时抓取窗口自动重新出现。仅当前页面会话有效（不写 localStorage，刷新页面恢复默认显示）；5 秒内再次点刷新会取消隐藏；「到期恢复」定时器不随 `status` 变化被清掉（顶栏静默检查把 `latest` 改回 `idle` 也不影响提示条按时回来）。失败与「发现新版本」行为不变。
- **注释同步**：`src/lib/refresh.ts` 文件头与 `checkNow` 注释补充 `latest` 由 `FreshnessNotice` 决定展示时长（约 5 秒后隐藏提示条并在下一次抓取窗口恢复），逻辑未改。
- **测试**：新增 `tests/refresh-schedule.test.ts`（8 项）覆盖常量、偶数小时窗口内 / 恰好等于窗口时刻 / 奇数小时 / 跨 UTC 日界 / 午夜整点 / 真实数据时刻，以及返回值严格大于入参且为 UTC 偶数小时第 12 分钟整；测试数量 19 文件 / 184 项。
- **文档**：`README.md`、`docs/TESTING.md`、`docs/OPERATIONS.md`、`docs/contract.md`、`DESIGN.md` 同步新行为与测试数量；README 文档索引与 CHANGELOG 标题改为第 1–19 轮。

## 第 20 轮（2026-12-26：来源状态页、分组 RSS、SEO 与聚类加固）

### 页面与导航
- **来源状态页 `/sources/`**（新增 `src/pages/sources.astro`，纯静态 SSR、不挂内容岛）：只读 `data/latest.json` 既有字段（`generatedAt`、`items.length`、`sources[].id/label/group/site/ok/stale/error/fetchedCount/itemCount/heatMode`），不新增数据字段与导航项。内容：页头（抓取时间与口径说明）→ 概览五项（启用来源 / 正常 / 沿用上次 / 失败 / 当前条目）→ 6 个分组页内锚点 `#<group.id>` → 每个分组一个面板（分组名、`N 个源 · M 条`、「进入分组页」/「本组 RSS」）→ 每来源行：状态徽标（正常 / 沿用上次 / 失败）、来源名官网外链、`heatMode: cumulative` 标「累计型指标 · 不计分」、条目数（「沿用 M 条」或「抓取 N → 保留 M 条」）、错误首行（截两行，完整首行放 `title`）；页尾链接 `/about/#about-sources`、`/about/`、`/`。
- **分组页头部入口**（`src/pages/group/[group].astro`）：标题行新增来源数徽标；新增「本组 RSS」→ `/group/<id>/rss.xml` 与「来源状态」→ `/sources/#<id>` 两个站内链接（新窗口，`h-10` 移动 / `sm:h-8` 桌面）。
- **入口与页脚**：页脚底部信息行新增「来源状态」链接，「数据说明」新增「订阅与来源」条目；`FailedSources` 新增「查看全部来源状态 →」；`/about/#about-sources` 新增来源状态页链接；聚焦榜「怎么选出」同行新增「完整口径与边界」→ `/about/#about-focus`。

### 分发与 SEO
- **分组 RSS**：新增 `src/lib/group-rss.ts`（`GROUP_RSS_MAX_ITEMS = 30`、`GROUP_RSS_DESCRIPTION_MAX_LENGTH = 300`、`GROUP_RSS_CHANNEL_SUFFIX`、`buildGroupRssItems` / `buildGroupRssChannel` / `buildGroupRssXml`）与 `src/pages/group/[group]/rss.xml.ts`；6 个分组各一份，按契约 v2 排序取前 30 条，`description` 为「来源：<label>。」+ 摘要（截 300 字），`pubDate` 取 `publishedAt`、缺失或非法回退 `generatedAt`，频道 `title` 为 `AI 日报 · <分组 label>`、`description` 后缀「；由 GitHub Actions 定时抓取（可能延迟）」、`lastBuildDate` = `generatedAt`（UTC）；无 `SITE_URL` 退回带 `BASE_PATH` 相对路径；空分组仍输出合法空频道。分组页 `<head>` 同时声明总 RSS 与本组 RSS 的 `alternate`。
- **CollectionPage JSON-LD**：`src/lib/seo.ts` 新增 `buildCollectionPageJsonLd`，首页与分组页输出 `CollectionPage`（`mainEntity` 为 `ItemList`，按 `sortByRank` 取前 10 条合法 http(s) 条目、`position` 从 1 递增；无合法条目时省略 `mainEntity`；`isPartOf` 指回 `WebSite`）。
- **robots 与 sitemap**：`Layout.astro` 为非 `noindex` 页输出 `<meta name="robots" content="max-image-preview:large">`（`/search/`、404 保持 `noindex`）；`sitemap.xml` 加入 `/sources/`（`lastmod` = `generatedAt` 东八区日期），`/about/` 改为不输出 `lastmod`，当前 18 个地址。

### 排序质量
- **短标题门槛与 containment**（`src/lib/focus-tokens.ts`）：导出 `MIN_TOKENS_FOR_CLUSTER = 3` 与 `CONTAINMENT_THRESHOLD = 0.85`；任一侧总 token < 3 时相似度为 0（不参与聚类）；containment 需较短侧 ≥ 4 token、交集 ≥ 4 token 且比例 ≥ 0.85 才生效，与三路 Jaccard 取最大；数字冲突优先返回 0；聚类阈值仍 0.6。
- **出版方后缀剥离**：新增 `stripPublisherSuffix`，仅剥离最后一个 ` - ` / ` | ` / ` – ` / ` — ` 分隔后、尾部命中 28 个白名单出版方（TechCrunch、The Verge、36氪、机器之心、量子位、IT之家 等）的后缀，剩余正文不足 2 字符则保留原题；`focus-cluster.ts` 的 `collectUnitTitles` 在 `tokenizeTitle` 前调用，只改聚类输入，不改展示标题。

### 抓取可靠性
- **可识别 UA**（`scripts/lib/http.ts`）：默认 UA 由浏览器 UA 改为 `ai-daily-fetcher/1.0 (+https://github.com/dubuqiangu/ai-daily)`；`resolveUserAgent` 优先级为显式 `options.userAgent` > 环境变量 `FETCH_USER_AGENT`（trim 非空）> 默认；`fetch.yml` 当前未注入该变量。
- **重试策略**：`DEFAULT_ATTEMPTS = 3`、`RETRY_BASE_DELAY_MS = 800`、`RETRY_JITTER_MS = 1200`、`MAX_RETRY_AFTER_MS = 10_000`；仅 408 / 429 / 5xx 与网络错误 / 超时重试（其余 4xx 不重试）；`parseRetryAfterMs` 支持秒 / 小数秒 / HTTP-date（过去日期为 0），非法/空/负数返回 null；无合法 `Retry-After` 时按 `800ms × attempt + 0–1200ms` 抖动退避；`HttpError` 新增 `retryAfterMs`。
- **配置注释**：`sources.yaml` 第 68 行 `official-recent` 注释由「低频源放宽到 45 天」改为「低频源放宽到 30 天」（与预设 `maxAgeDays: 30` 一致；三个低频源源级仍为 45 天，配置值未变）。
- **当前快照（2026-12-26T04:58:52Z）**：792 条 / 58 源，45 个正常、13 个沿用上次（12 个官方 YouTube 频道 `yt-*` HTTP 503 + `import-ai` HTTP 403）、0 个失败；前一日 `2026-12-25` 为 809 条 / 58 源（全部正常）。

### 测试
- 新增 `tests/focus-tokens.test.ts`（13 项）、`tests/group-rss.test.ts`（10 项）、`tests/http.test.ts`（13 项）；`tests/focus-clustering.test.ts` 20 → 22 项（出版方后缀剥离与极短标题端到端用例）；`tests/seo.test.ts` 11 → 15 项（CollectionPage 用例）；共 **22 文件 / 226 项**。

### 文档
- `README.md`、`DESIGN.md`、`docs/contract.md`、`docs/CONFIG.md`、`docs/OPERATIONS.md`、`docs/TESTING.md` 与 `docs/CHANGELOG.md` 同步本轮全部改动：来源状态页、分组页头部入口与页脚入口、6 个分组 RSS、CollectionPage JSON-LD 与 `max-image-preview:large`、sitemap 18 地址、聚类加固、UA 与重试策略、`FETCH_USER_AGENT`、22 文件 226 项测试与当前快照（792 条 / 58 源，13 沿用上次、0 失败）；README 文档索引与 CHANGELOG 标题改为第 1–20 轮。
