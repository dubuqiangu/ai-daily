# ai-daily

每日 AI 资讯聚合站：定时抓取 GitHub 热榜、AI 新闻、官方动态、论文、Newsletter 与中文源，归一化为统一 JSON 契约，生成人可读的每日 Markdown 日报，并以 Astro 静态站发布到 GitHub Pages。

- 数据契约（两端共同遵守）：[docs/contract.md](docs/contract.md)
- 信息源与每日摘要配置：[sources.yaml](sources.yaml)
- 环境变量示例：[.env.example](.env.example)
- 设计规范：[DESIGN.md](DESIGN.md)

## 特性

- **多源聚合**：RSS / Atom、RSSHub 路由、JSON API、HTML 页面四类源，失败隔离（单源失败不影响其他源），失败源可沿用上一轮数据（`stale`）
- **数据契约 v2**：URL 规范化 + 跨源去重（`matchedSources`）、源内名次分 `heatScore`（0-100）跨源统一排序、累计型热度源（`heatMode: cumulative`）不参与名次分、源状态可观测（`ok` / `stale` / `error`）
- **源内过滤**：时间窗口（`maxAgeDays`）、关键词白名单 / 黑名单（`includeKeywords` / `excludeKeywords`）、丢弃无日期条目（`skipUndated`），支持预设复用
- **可见性**：源失败/陈旧状态、条目来源、原始热度文案（`heatLabel`）与 AI 摘要来源（`feed` / `ai`）都可区分
- **可选 AI 摘要**：OpenAI 兼容端点，只为空摘要条目补一句中文摘要、生成"今日概要"，带 `data/ai-cache.json` 缓存、防编造约束与失败降级
- **每日 Markdown 日报**：`docs/daily/YYYY-MM-DD.md`，条目摘要按标点边界截断到约 150 字并做 Markdown 转义
- **结构化日报页**：`/daily/`（最新一期）与 `/daily/YYYY-MM-DD/`（历史归档）在构建期解析 Markdown 为结构化视图，解析失败回退原始 Markdown
- **纯静态**：无数据库、无服务端；构建时读取 `data/latest.json` 与 `docs/daily/`，支持子路径部署（GitHub Pages 项目站）；访问时无法服务端重新抓取，数据更新由 GitHub Actions 或本地脚本完成
- **静态站刷新检查**：构建期产出 `/meta.json`（仅抓取时间与计数），页面头部「刷新」按钮与过期提示可检查是否有新版本；有新版本时带缓存破坏参数重新加载当前页
- **自动化**：GitHub Actions 每 2 小时抓取、校验、提交数据（支持 `workflow_dispatch` 手动触发）；push 到 `main` 或 `fetch` 成功完成后（`workflow_run`）自动构建部署 Pages；本地可用 `npm run refresh` 一次完成抓取 + 日报
- **全站搜索（`/search/`）**：构建期生成静态索引 `/search-index.json`（精简字段），页面挂载后按需拉取；React 岛屿 + 分组筛选（全部 / GitHub / 新闻 / 官方 / 论文 / Newsletter / 中文），ASCII 按整词边界、中文按子串、多词 AND，标题命中排在摘要与来源之前；`?q=` / `?group=` 写入地址栏可分享与刷新还原；结果行复用 `ItemRow`（已读状态与全站一致）；无 JS 时 `<noscript>` 给出导航链接与前 10 条热门内容兜底；搜索页为内部结果页，输出 `noindex` 且不在 `sitemap.xml` 中
- **SEO 与订阅**：`/rss.xml`（最近 30 期日报）、`/sitemap.xml`（首页（聚焦）、6 个分组、`/daily/`、各期日报与 `/about/`，随日报期数增长）、`/robots.txt`、`/about/` 关于页、404 页（`noindex`）；`canonical`、Open Graph / Twitter Card（`public/og-image.png` 1200×630）、JSON-LD（WebSite + SearchAction、日报页 Article）；仅在配置 `SITE_URL` 时输出绝对 URL，未配置时跳过这些标签，不输出 localhost 或占位域名
- **运维可观测**：`node scripts/diagnose.mjs --summary` 输出 GitHub Flavored Markdown 数据健康摘要（`GITHUB_STEP_SUMMARY` 存在时追加写入 job summary，否则打印 stdout）；`fetch.yml` 失败自动创建/评论 `[ops] 定时抓取失败` issue、恢复后评论并关闭；`pages.yml` 部署后带缓存破坏参数冒烟检查首页 `canonical` 与 `/meta.json` 的 `generatedAt`（只告警，不改部署结论）

## 技术栈

- **前端**：Astro 5 + React 19 岛屿 + Tailwind CSS 4 + Recharts + Radix UI，静态导出；视觉遵循根目录 [DESIGN.md](DESIGN.md)（Linear 基底 + 翠绿热度强调色，深色默认 + 浅色两套表面阶梯，不引入新字体包/新 UI 库，继续用 Inter Variable + Noto Sans SC + Tailwind 4 + lucide + Radix）；`/meta.json` 由 `src/pages/meta.json.ts` 在构建期生成；日报回退 Markdown 经 `rehype-sanitize` 白名单净化，站外链接由 `rehypeDailyExternalLinks` 统一补 `target/rel`
- **数据脚本**：TypeScript（`tsx` 直接运行），`rss-parser`、`yaml`，零数据库
- **测试**：`node:test` + `tsx --test`，TypeScript 类型检查 `tsc --noEmit`
- **搜索与 SEO 纯函数**：`src/lib/search.ts` / `seo.ts` / `xml.ts` / `rss.ts` / `sitemap.ts` 不依赖 Astro 运行时，搜索岛、构建期端点与单测共用同一套实现；不新增依赖包
- **CI/CD**：GitHub Actions（`fetch.yml` / `pages.yml`）+ GitHub Pages；失败告警通过 issue 跟踪，部署后冒烟检查用 `curl`
- **运行时**：Node.js >= 20

## 目录结构

```
ai-daily/
├─ .github/workflows/
│  ├─ fetch.yml           # 每 2 小时抓取 → 日报 → diagnose --summary → 门禁（typecheck/test/build）→ 提交 data/ 与 docs/daily/；失败开/评论告警 issue，恢复后关闭
│  └─ pages.yml           # push main / workflow_dispatch / fetch 成功后 workflow_run 构建并部署 Pages，部署后冒烟检查
├─ scripts/
│  ├─ fetch-all.ts        # 抓取编排：并发抓取 → 源内过滤 → 规范化/去重 → per-source cap → heatScore → 失败回填 → 写 data/
│  ├─ generate-daily.ts   # 读 latest.json → 可选 AI 摘要（逐条 + 今日概要，回写数据）→ 生成每日 Markdown（摘要截断 150 字 + 转义）
│  ├─ diagnose.mjs        # 数据健康诊断（源状态、归属贡献、URL 合法性、热度覆盖、host 分布、源域名直链、每日 MD）；--summary 输出 Markdown 摘要，导出 buildMarkdownSummary
│  └─ lib/
│     ├─ config.ts        # sources.yaml 加载/校验（含必填 site 的 http(s) 校验）、filterPreset 合并、fieldMap
│     ├─ sources.ts       # rss / rsshub / json / html 各源 adapter 与解析器
│     ├─ http.ts          # 带 UA/超时/重试的 fetch
│     ├─ filter.ts        # 源内过滤（maxAgeDays / includeKeywords / excludeKeywords / skipUndated）
│     ├─ url.ts           # URL 规范化、isHttpUrl、item id（sha1 前 8 位）
│     ├─ dedupe.ts        # 跨源去重合并（非累计源优先）、per-source cap、归属贡献计数
│     ├─ heat.ts          # heatScore 源内名次分（跳过 heatMode: cumulative 源）与跨源排序
│     ├─ date.ts          # Asia/Shanghai 日期/时间格式化
│     ├─ text.ts          # Markdown 转义、安全 URL、标题链接、文本清洗、标点边界截断、HTML 实体解码
│     ├─ env.ts           # 最小 .env 加载器、ENABLE_AI_SUMMARY 开关解析
│     ├─ ai-cache.ts      # data/ai-cache.json 读写
│     ├─ ai-summary.ts    # OpenAI 兼容端点：逐条摘要 + 今日概要（含防编造 Prompt、整句裁剪与解析校验）
│     └─ types.ts         # 契约与配置类型
├─ src/
│  ├─ pages/
│  │  ├─ index.astro          # 聚焦页 / 首页（信息聚焦 + 今日日报 + 全站热门 + 按分组浏览）
│  │  ├─ 404.astro            # 404 页（noindex；返回聚焦 / 每日摘要 / 搜索 / 分组入口）
│  │  ├─ about.astro          # 关于本站 /about/（纯静态信任页）
│  │  ├─ meta.json.ts         # 构建期静态端点 /meta.json（generatedAt / itemCount / sourceCount）
│  │  ├─ search.astro         # 全站搜索页 /search/（GlobalSearch 岛 + <noscript> 兜底）
│  │  ├─ search-index.json.ts # 构建期静态端点 /search-index.json（精简搜索索引）
│  │  ├─ rss.xml.ts           # 构建期静态端点 /rss.xml（最近 30 期日报）
│  │  ├─ sitemap.xml.ts       # 构建期静态端点 /sitemap.xml
│  │  ├─ robots.txt.ts        # 构建期静态端点 /robots.txt
│  │  ├─ group/[group].astro  # 6 个分组页
│  │  └─ daily/
│  │     ├─ index.astro       # /daily/ 最新一期日报（canonical 指向最新一期）
│  │     └─ [date].astro      # /daily/YYYY-MM-DD/ 历史日报
│  ├─ components/
│  │  ├─ layout/              # Layout（SEO meta / JSON-LD / 页脚 RSS）、Header、Sidebar、FreshnessNotice、RefreshButton
│  │  ├─ search/              # GlobalSearch（索引拉取、查询与分组、URL 同步）、SearchGroupChips、SearchResults、SearchGuide、SearchEmptyState、SearchStatusPanel
│  │  ├─ overview/            # DailyDigestCard、SnapshotStats、FailedSources、SourceCredibility、UsageTips、GroupCards、OverviewRail
│  │  ├─ focus/               # FocusBoard（聚焦榜今日/本周/本月三档）、FocusPeriodSwitch、FocusEntryRow、focus-rules（理由文案与门槛常量）
│  │  ├─ feed/                # TopBoard、BoardPeriodSwitch、FeedList、ItemRow、SourcePanel
│  │  ├─ daily/               # DailyPage、DailyEntryRow、DailyHistory
│  │  ├─ charts/HeatChart.tsx # 各来源条目数条形图（右栏紧凑版前 8，来源名可点官网）
│  │  ├─ theme/ThemeToggle.tsx
│  │  └─ ui/                  # badge / button / switch
│  ├─ lib/
│  │  ├─ data.ts              # feed 数据、分组、排序（byRankDesc / byPublishedDesc）与 Top 榜候选池
│  │  ├─ daily-description.ts # 日报页 meta description（今日概要优先，截到 150 字）
│  │  ├─ daily-document.ts    # 解析 docs/daily/*.md 为结构化日报（按 URL 从 latest.json 回填来源/时间等）
│  │  ├─ daily-docs.ts        # 构建期扫描日报文件并按需加载原始 Markdown
│  │  ├─ daily-summary.ts     # 首页「今日日报」卡片摘要（复用 daily-document 解析后裁剪）
│  │  ├─ format.ts            # 时间/相对时间/热度文案/HTML 实体解码/数据过期判断
│  │  ├─ prefs.ts             # localStorage 偏好（主题、隐藏源、已读、信息源筛选展开状态）
│  │  ├─ refresh.ts           # 刷新状态机：带时间戳拉 /meta.json 比对 generatedAt（检查 / 刷新 / 静默检查）
│  │  ├─ search.ts            # 全站搜索纯逻辑：分词、整词/CJK 匹配、相关性排序、分组筛选、索引构建
│  │  ├─ seo.ts               # canonical / Open Graph / JSON-LD 构建（重导出 xml / rss / sitemap）
│  │  ├─ xml.ts               # XML 转义与东八区日期（xmlDate）
│  │  ├─ rss.ts               # RSS 2.0 XML 构建与 RFC 822 发布时间
│  │  ├─ sitemap.ts           # sitemap.xml 构建
│  │  ├─ archive-files.ts     # 服务端读取 data/YYYY-MM-DD.json 归档（文件名排序、日期校验、跳过坏文件、透传 generatedAt）
│  │  ├─ weekly-board.ts      # 首页周榜纯函数：归档日期窗口、同 URL 跨天合并、排序与每源 cap
│  │  ├─ weekly-archives.ts   # 服务端基于 archive-files 汇总周榜（仅构建期）
│  │  ├─ focus.ts             # 首页「信息聚焦」公共 API（桶文件，重导出以下 focus-* 模块）
│  │  ├─ focus-types.ts       # 信息聚焦类型、窗口天数与榜单容量常量
│  │  ├─ focus-url.ts         # 聚焦 URL 规范化（scripts/lib/url.ts normalizeUrl 的超集）
│  │  ├─ focus-tokens.ts      # 标题分词、数字/版本冲突守卫与三路相似度
│  │  ├─ focus-cluster.ts     # 候选过滤、机构归一、URL 单元与并查集聚类
│  │  ├─ focus-score.ts       # 聚焦分五项、相关报道（按机构聚合）与配额选取（MIN_FOCUS_SCORE = 30）
│  │  ├─ focus-board.ts       # 日期窗口、日界锚点（generatedAt / 东八区日界）与三张榜组装
│  │  ├─ focus-archives.ts    # 服务端读取归档并构建三张聚焦榜（loadFocusBoards，仅构建期）
│  │  ├─ types.ts / url.ts / utils.ts
│  └─ styles/global.css       # 深/浅色 token（canvas / surface-1..4 / hairline / ink / accent / warning / danger）、@theme inline 暴露 Tailwind 颜色、.num / .edge-top / .scroll-thin / .scroll-side / .daily-prose / .skip-link 样式与 prefers-reduced-motion 降级
├─ public/
│  ├─ favicon.svg             # 站点图标
│  └─ og-image.png            # 社交分享图（1200×630）
├─ data/                  # 自动生成：latest.json、YYYY-MM-DD.json 当日归档（启用 AI 摘要时另有 ai-cache.json）
├─ docs/
│  ├─ contract.md         # 数据契约 v2
│  └─ daily/              # 自动生成：每日 Markdown 日报 YYYY-MM-DD.md
├─ tests/
│  ├─ daily-description.test.ts # 日报 meta description 回退顺序与截断
│  ├─ daily-overview.test.ts # 日报总览纯函数：概要清洗、回退、生成摘要与分组拆解
│  ├─ date.test.ts        # Asia/Shanghai 日期/时间
│  ├─ diagnose-summary.test.ts # buildMarkdownSummary：标题、计数、表格转义/截断、无告警
│  ├─ feed-output.test.ts # escapeXml、xmlDate、rssPubDate、buildRssXml、buildSitemapXml
│  ├─ focus-archives.test.ts # 信息聚焦归档读取：loadFocusBoards 跳过坏归档、generatedAt 透传、readArchiveFiles 排序/校验与空目录
│  ├─ focus-board.test.ts # 信息聚焦榜单：五类分值、日界与 generatedAt、48h 过滤、配额（≥30 / 每组 ≤3 / 同源 ≤2 / 放宽顺序）、related 聚合与截断、空窗口与非法条目
│  ├─ focus-clustering.test.ts # 信息聚焦聚类：URL 归一与 parity、分词/相似度/数字冲突、机构归一、URL 单元与标题近重复合并、并查集传递闭包、高频 token 与两次构建确定性
│  ├─ heat.test.ts        # heatScore 名次分、cumulative 源与跨源排序
│  ├─ markdown.test.ts    # Markdown 转义、安全链接、摘要与今日概要标点边界裁剪、清洗
│  ├─ search.test.ts      # tokenizeQuery、整词/CJK 匹配、相关性排序、分组筛选、buildSearchIndex
│  ├─ seo.test.ts         # buildCanonical、normalize*、stripBasePath、Open Graph、JSON-LD、clampText
│  ├─ sources.test.ts     # 源解析辅助、外链提取、关键词边界、源内过滤与 sources.yaml site 必填校验
│  ├─ url.test.ts         # URL 规范化、跨源去重合并（含累计源优先级）与归属贡献计数
│  └─ weekly-board.test.ts # 首页周榜：归档日期窗口、跨天合并、排序、每源 cap 与归档读取
├─ sources.yaml           # 信息源、过滤预设与每日摘要配置
├─ DESIGN.md              # 前端设计规范（Linear 基底 + 翠绿强调色）
├─ .env.example           # 本地环境变量示例
├─ astro.config.mjs       # Astro 配置（BASE_PATH / SITE_URL 注入；日报 Markdown 白名单净化、rehypeDailyExternalLinks、rehypeDailyOverview）
└─ package.json
```

## 快速开始（PowerShell）

```powershell
npm install          # 安装依赖（或 npm ci）
npm run dev          # 本地预览站点（http://localhost:4321）
npm run fetch        # 抓取所有启用源 → data/latest.json + data/YYYY-MM-DD.json
npm run daily        # 读 latest.json → 生成 docs/daily/YYYY-MM-DD.md（可选 AI 摘要）
npm run refresh      # 等价于 npm run fetch && npm run daily（重新抓取并生成日报）
npm run build        # 构建静态站点到 dist/
npm run typecheck    # TypeScript 类型检查
npm run test         # 运行单元测试
npm run diagnose     # 诊断 data/latest.json（源状态、归属贡献、URL 合法性、host 分布等）
node scripts/diagnose.mjs --summary   # 额外输出 Markdown 健康摘要（有 GITHUB_STEP_SUMMARY 时追加写入）
```

无需数据库、无需服务端：站点是纯静态产物（`dist/`），`data/` 与 `docs/daily/` 都是仓库内的普通文件，由抓取脚本生成并提交。页面右上角「刷新」只检查构建产物是否有更新版本（见「刷新与数据更新」），不会在服务端重新抓取。

`npm run diagnose` 默认退出码为 0（问题以 `WARN:` 打印，仅有 WARN 不影响退出码）；需要 CI 门禁时可用 `npm run diagnose:strict`（等价 `node scripts/diagnose.mjs --strict`；Windows 下 `npm run diagnose -- --strict` 在部分 npm 版本会被当成 npm 自身参数而报错），存在告警时退出码为 1。`data/latest.json` 缺失或 JSON 解析失败时始终退出 1。加 `--summary`（`node scripts/diagnose.mjs --summary`）会额外输出 Markdown 健康摘要：设置了 `GITHUB_STEP_SUMMARY` 时追加写入该文件，否则打印到 stdout；摘要由导出的纯函数 `buildMarkdownSummary` 生成，测试可直接 import，主流程有 `resolve(process.argv[1]) === fileURLToPath(import.meta.url)` 守卫，import 不会触发运行。注意「每日 MD 是否存在」按 **数据抓取时间对应的 Asia/Shanghai 日期**（`latest.json` 的 `generatedAt`）判断：若 `data` 更新后还没跑 `npm run daily`，会报一条对应日期 MD 缺失的 WARN。2026-12-20 数据实测：`npm run diagnose:strict` 退出码 0、无 WARN（473 条 / 27 源全部 `ok`）。

## 数据流与规则

```
sources.yaml
  └─ npm run fetch（scripts/fetch-all.ts）
       ├─ data/latest.json              最新快照，前端构建时读取
       └─ data/YYYY-MM-DD.json          当日归档（Asia/Shanghai 日期；本轮至少一个源成功时覆盖写当天归档）
            └─ npm run daily（scripts/generate-daily.ts）
                 ├─ data/ai-cache.json   AI 摘要缓存（仅启用 AI 摘要且生成成功时写入/更新）
                 ├─ data/latest.json + 归档（启用 AI 摘要时回填 summary / summarySource）
                 └─ docs/daily/YYYY-MM-DD.md
```

**抓取编排（`fetch-all.ts`）**

1. 加载项目根 `.env`（不覆盖已存在的环境变量），校验 `sources.yaml`（非法配置直接报错退出），只抓 `enabled: true` 的源。
2. 并发受控抓取（每批 5 个源）；单源异常只记录，不影响其他源；**抓到 0 条视为失败**（防止解析器失效被静默当成功）。
3. 源内过滤（`filterPreset` + `filter`，源级同名键覆盖预设）→ URL 规范化并丢弃非法 URL → 跨源去重合并 → per-source cap（如 `papers-cool` 保留最新 30 条）→ 按源计算 `heatScore`（`heatMode: cumulative` 的源跳过排名、`heatScore` 恒为 `null`）。
4. 全源失败：**不写入** `data/latest.json` / 归档（保持上一轮文件不变）并以非零退出码结束；CI 中该步骤失败后不会提交坏数据。
5. 部分源失败：沿用上一轮 `data/latest.json` 中该源、且 URL 未被本轮其他条目占用的条目，状态标为 `ok:false, stale:true, error`；没有可沿用条目则只标 `ok:false, error`。沿用回填的累计型源条目同样强制 `heatScore = null`。
6. 写 `data/latest.json` 与当天归档（覆盖写，日期按 Asia/Shanghai）。

**URL 规范化与跨源去重**

- 规范化规则（`scripts/lib/url.ts`）：去 `utm_*` / `ref` / `ref_src` / `fbclid` / `gclid` / `mc_cid` / `mc_eid` 跟踪参数、host 小写、去末尾斜杠（根路径除外）、arXiv `abs` 链接去 `vN` 并统一为 `https`。非法或非 http(s) URL 在准备阶段丢弃。
- 同规范化 URL 跨源合并为一条：**非累计源优先于累计源**（避免累计点击/被引在合并时压过正常源、让正常源丢掉名次分，累计源写入 `matchedSources`）；其余按原有规则：有 `heat` 的优先，都有 `heat` 取更高者，否则 `publishedAt` 较新者；被合并掉的来源写入 `matchedSources`（去重、不含主来源，排序稳定）。
- item id = `{sourceId}-{sha1(规范化 url) 前 8 位}`。

**itemCount 口径（归属贡献数）**

- `sources[].itemCount` = 该源在最终 `items[]` 中的**归属贡献数**：主来源 `sourceId` 命中的条目计 1，其余条目 `matchedSources` 命中该源再计 1。合并条目对双方都计入，因此 `sum(itemCount)` 可以大于 `items.length`（2026-12-20 实测：arXiv 主来源 0 条，但归属贡献 30 条——全部与 Cool Papers 合并；当轮 473 条、27 源全部 `ok`，源 `itemCount` 合计 546）。
- `sources[].fetchedCount` = 本轮抓到的原始条目数（过滤/去重前；0 表示抓取失败或 0 条）。
- 页面展示/图表统一用 `itemCount`；详见 [docs/contract.md](docs/contract.md)。

**heatScore（源内名次分）**

- 同源内按 `heat` 降序排名（`heat` 相同按 `publishedAt` 降序，再按 `id` 升序保证确定性），`heatScore = max(0, 100 - (r - 1) * 10)`：第 1 名 100、第 2 名 90 … 第 10 名 10、第 11 名起 0。
- 无 `heat` 的条目 `heatScore = null`（没有热度的源全部为 `null`），前端不以 0 代替；无 `heat` 的条目不占名次。
- 跨源排序统一只用 `heatScore` 降序 → `publishedAt` 降序 → `id`；无 `heatScore` 的排在带分数条目之后、按 `publishedAt` 降序。各源第 1 名同为 100 分，避免单源霸榜。
- 首页周榜不引入新分数：把近 7 天归档里同 URL 每天的 `heatScore` 累加为 `totalScore`（每天各自沿用同一套源内名次分，`null` 不计不补 0），周榜条目的 `heatScore` 字段固定为 `null`，排序与展示口径见下文「聚焦页 / 首页」周榜说明。
- 原始热度（star 增量 / points / upvotes / 累计点击 / 被引等）各源量纲不可比，仅通过 `heatLabel` 展示，不参与跨源比较。
- `heatScore` 在去重与 per-source cap 之后计算；字段定义、归档规则与每日 MD 格式见 [docs/contract.md](docs/contract.md)。

**累计型热度（`heatMode: cumulative`）**

- 在 `sources.yaml` 的源配置上声明 `heatMode: cumulative`（`data/latest.json` 的 `sources[]` 也会带上同名字段）：表示该源热度是**累计型指标**（累计点击、被引次数等随时间只增不减的量）。
- 目前 `hellogithub`（累计点击，`heatLabel` 形如 `累计点击 3832`）与未启用的 `semantic-scholar`（被引次数，`heatLabel` 形如 `被引 N`）属于累计型。
- 契约行为：条目的 `heat` / `heatLabel` 保留用于展示，但 `heatScore = null`；因此**不参与源内名次分、跨源榜（全站热门 Top 10 日榜与周榜）与每日要点/分组排序（这些条目按发布时间参与时间排序）**，避免几周前的旧条目凭累计数字霸占"今日热度"；周榜中这类条目 `scoredDays = 0`，保留在候选池未计分段按发布时间展示。
- 实现位置：`computeHeatScores(items, cumulativeSourceIds)` 跳过累计源；`fetch-all.ts` 在最终输出和 `stale` 回填时都会把累计源条目的 `heatScore` 置为 `null`；跨源合并时累计源不会压过非累计源（见上）。
- 2026-12-20 实测：`hellogithub` 抓取 20 条 → 过滤后 5 条 AI 相关条目，均保留 `heatLabel`（如 `累计点击 3832`）且 `heatScore` 为 `null`。

## 刷新与数据更新

站点是纯静态产物，访问时无法在服务端重新抓取。前端提供「检查新版本 + 重新加载当前页」的刷新能力，真正更新数据仍靠 GitHub Actions 或本地脚本。

- **构建期元信息端点**：`src/pages/meta.json.ts` 生成静态 `/meta.json`，只返回 `{ generatedAt, itemCount, sourceCount }`（无凭据、无完整条目数据），响应头带 `Cache-Control: no-store`。
- **头部「刷新」按钮**（`src/components/layout/RefreshButton.tsx`，React island，位于 Header 右侧、靠近抓取时间与主题切换）：桌面显示「刷新」文字，移动端收成图标（`aria-label="刷新数据"`）。点击后由 `src/lib/refresh.ts` 的状态机带时间戳和 `cache: "no-store"` 拉取 `meta.json`，与页面内 `generatedAt` 比对：
  - 相同 → 提示「已是最新数据」；请求失败 → 明确显示失败原因（如「站点返回 503」「网络不可用」「返回内容格式异常」）并变为「重试」；
  - 更晚 → 提示「发现新版本，正在刷新…」，带缓存破坏参数 `?r=时间戳` 重新加载当前页（保留其他查询参数与 hash）；主题、隐藏源、已读等偏好存在 `localStorage`，不受影响；
  - 检查中 / 刷新中按钮禁用并带 `aria-busy`，避免重复点击；SSR 初始态固定为 `idle`，不会出现 hydration 警告。
- **过期提示联动**：`FreshnessNotice`（抓取超过 6 小时）除提示外提供「立即刷新」按钮（运行中带 `aria-busy`），检查结果（已是最新 / 失败原因 / 正在刷新）显示在同一提示条内，失败可重试；第 6 轮起提示条位于 sticky 顶栏之外、随页面滚动滚走，不再长期占用视口顶部。
- **页面重新可见时静默检查**：`RefreshButton` 监听 `visibilitychange`，页面重新可见且距上次检查超过 5 分钟时静默拉取 `meta.json`；有新版本只在页面右下角弹出非侵入提示「发现新版本 / 点击刷新 / 关闭」，不强制自动刷新；静默检查失败不打扰阅读。
- **真正更新数据**：GitHub Actions 的 `fetch.yml` 定时每 2 小时抓取（`0 */2 * * *`）并支持在 Actions 页面手动 `workflow_dispatch` 触发；提交 `data/` 与 `docs/daily/` 后由 `pages.yml` 重新构建部署 Pages（`fetch` 成功完成也会通过 `workflow_run` 触发一次部署），刷新按钮才能看到新的 `generatedAt`。本地更新可跑 `npm run refresh`（= `npm run fetch && npm run daily`），再 `npm run build`。
- **更新频率与归档口径**：数据每 2 小时抓取并重算当天日报（当天归档 `data/YYYY-MM-DD.json` 与 `docs/daily/<date>.md` 被当日最新快照覆盖），历史日期以归档为准；站点文案只承诺「每 2 小时更新」，不承诺「每天 0 点发布」。

## 全站搜索（`/search/`）

- **入口**：顶栏右侧搜索图标（`aria-label="搜索全部内容"`，当前页带 `aria-current="page"`）、左侧栏「全站搜索」、移动端横滑导航「搜索」项；404 页也提供入口。
- **静态索引**：`/search-index.json` 由 `src/pages/search-index.json.ts` 在构建期用 `buildSearchIndex(feed)` 生成：每条保留 `id` / 标题 / URL / 来源 id 与 label / 分组 / 摘要（截断到 200 字）/ 发布时间 / `heatLabel`（去首尾空白）/ `heatScore` / 累计型源的 `heatMode: "cumulative"` / `matchedSources`，空字段省略；不含凭据。搜索页挂载后才按需 `fetch`（带 `BASE_PATH` 前缀），同一页面会话内缓存，失败时显示原因并可「重试」。
- **搜索规则**（`src/lib/search.ts`，客户端岛屿与单测共用）：
  - 查询按空白拆词、转小写、去重，多词之间为 **AND**（每个词都要命中标题、摘要或来源名之一）；
  - ASCII 词按整词边界匹配（`ai` 不命中 `OpenAI`，`openai` 命中 `OpenAI-compatible`）；CJK 按子串匹配（`开源` 命中 `开源模型`）；
  - 排序：相关性（标题命中 3 分 > 摘要命中 2 分 > 来源名命中 1 分，逐词累加）降序，同分按 `heatScore` 降序 → `publishedAt` 降序 → `id` 升序；
  - 空查询按上述默认排序返回当前分组全部条目；分组筛选为 `all` / `github` / `ai-news` / `papers` / `newsletter` / `cn`（与 TopBoard 同名同序）。
- **交互**：查询与分组经 150ms 防抖写回地址栏 `?q=` / `?group=`（刷新或分享链接可还原）；结果按 100 条一页渲染，底部「显示更多（还有 N 条）」追加；空查询时显示引导（建议词 + 前 10 条热门预览）；无结果空态按是否筛选分组提供「清空搜索 / 查看全部分组」；结果行复用 `ItemRow`，来源官网外链与已读状态与全站一致；搜索范围覆盖全部条目，不受信息源隐藏设置影响。
- **无 JS 兜底**：`<noscript>` 隐藏搜索岛，服务端直出聚焦（首页）/ 6 个分组 / 每日摘要导航与前 10 条热门内容链接。

## SEO、订阅与站点发现

- **页面 meta（`src/components/layout/Layout.astro` + `src/lib/seo.ts`）**：
  - `canonical`：默认取当前路径（去掉 `BASE_PATH` 前缀）；`/daily/` 聚合页显式指向最新一期；404 页与 `/search/` 输出 `noindex` 且不输出 canonical 与 JSON-LD（`/search/` 为内部搜索结果页，无独有内容）；
  - Open Graph / Twitter Card：`og:title` / `og:description` / `og:type`（日报页 `article`，其余 `website`）/ `og:site_name` / `og:locale=zh_CN`；有 canonical 时输出 `og:url`；有站点配置时输出 `og:image`（`/og-image.png`，1200×630）与 `summary_large_image`，无图时为 `summary`；
  - JSON-LD：全站 `WebSite`（含 `SearchAction`，目标 `/search/?q={search_term_string}`），日报页额外输出 `Article`（`datePublished`、`publisher`、`isPartOf` 指回 `WebSite`）；序列化时转义 `<`、`>`、`&` 与行分隔符，避免标题中的 `</script>` 逃逸；
  - **仅配置 `SITE_URL` 时输出**：本地默认构建 `Astro.site` 为空，canonical / `og:url` / `og:image` / JSON-LD 整体跳过，绝不输出 localhost 或占位域名。
- **RSS（`/rss.xml`）**：`src/pages/rss.xml.ts` 取最近 30 期 `docs/daily/*.md`，每期一条 `<item>`（链接与 `guid isPermaLink="true"` 都指向 `/daily/YYYY-MM-DD/`，`pubDate` 按东八区当天 00:00 换算为 RFC 822）；描述优先「今日概要」，否则「统计行：标题（来源：X）；…」，截到约 300 字；标题 / 链接 / 描述经 XML 转义；`CHANNEL_DESCRIPTION` 统一为 `聚合 GitHub 热榜、AI 新闻、官方动态、论文、Newsletter 与中文源，按热度排序并直达原文；可订阅 RSS。`；有 `SITE_URL` 时输出绝对地址，否则退回站内相对路径。
- **sitemap（`/sitemap.xml`）**：首页、6 个分组、`/daily/`、各期日报与 `/about/`（共 11 个地址）；已移除 `/search/`（内部搜索结果页输出 `noindex`）；`lastmod` 取东八区日期（`xmlDate`），无有效时间则省略；无 `SITE_URL` 时退回相对路径（仍是合法 XML，构建不失败）。
- **robots（`/robots.txt`）**：`User-agent: *` + `Allow: /`；有 `SITE_URL` 时追加 `Sitemap: <绝对地址>/sitemap.xml`。
- **404 页（`404.astro`）**：标题「没有找到这个页面」，提供「返回聚焦 / 查看每日摘要 / 全站搜索」与 6 个分组入口；`noindex`，不输出 canonical 与 JSON-LD。
- **关于本站（`/about/`）**：`src/pages/about.astro` 纯静态信任页（不挂内容岛，全部内容在 SSR HTML 中，禁用 JS 也能读全；只继承 Layout / Header 固有的 3 个壳层岛：刷新、主题、过期提示），标题「关于本站 · AI 日报」、canonical 路径 `/about/`；内容涵盖定位「一页看完今天 AI 与开源热点」、怎么工作（每 2 小时抓取 N 个来源 → 同一链接合并去重 → 来源内按名次计分再合并排序 → 写入每日摘要并按日期归档）、信息聚焦（首页默认先展示聚焦榜：今日 8 / 本周 10 / 本月 12 条，聚焦分 ≥ 30 才入选、达标不足不补；同一事件只留 1 条；聚焦分构成 热度 0–60 / 共现 0–30 / 持续 0–20 / 首发 0–10 / 时效 0–10；配额每组 ≤ 3、同源 ≤ 2；三档窗口与归档不足如实标注；构建期快照不随隐藏源或已读变化）、数据来源与口径（6 个分组及各来源官网外链）、更新与归档（当天日报为当日最新快照、历史日期以归档为准、已有 K 期）、隐私（无需注册 / 无账号 / 无第三方追踪脚本 / 偏好仅存本机）、已知不足（Newsletter、中文源与官方动态暂无排名分、AI 概要需在仓库配置 LLM Secrets 才会出现在 CI 日报里、周榜取决于归档天数、聚焦榜的边界：周/月榜随归档天数累积、归档不足按已有天数标注，同系列不同场次标题可能被合并，过短标题可能漏并，聚焦榜为构建期快照）、GitHub 仓库与 RSS；数字在构建期动态插值，不新增顶栏导航项。
- **页脚链接**（`Layout.astro`）：全站页脚信息条末尾保留「RSS 订阅」链接（站内 `/rss.xml`），并新增「关于本站」（站内 `/about/`）与「GitHub 开源仓库」（`https://github.com/dubuqiangu/ai-daily`，`target="_blank" rel="noopener noreferrer"`）两个文字链接；**唯一站外链接是 GitHub 仓库**。`Layout` 的 `<head>` 同时输出 `<link rel="alternate" type="application/rss+xml">`。

## 信息源管理

### 增 / 删 / 隐藏源

- **增删或下线抓取**：只改 `sources.yaml`。`enabled: false` 的源抓取时跳过、也不会出现在站点数据里；删除条目则完全移除。
- **来源官网外链**：`sources.yaml` 与 `data/latest.json` 的 `sources[]` 都含必填 `site`（来源官网/榜单页，不是 feed 端点；`scripts/lib/config.ts` 校验必须是合法 http/https URL）。前端所有展示来源名的位置都从 `sources[].site` 渲染外链（`target="_blank" rel="noopener noreferrer"`），并用 `isSafeExternalUrl` 守卫，缺失或非法时回退纯文本：信息源筛选面板、条目行（标题是主链接，来源名是独立官网链接，互不嵌套 `<a>`）、全站热门榜、日报条目行、今日日报卡片、失败来源卡、来源条目数图表（Y 轴来源名与 Tooltip）、聚焦榜条目来源名、首页右栏「数据概况」的最热条目来源名；日报 Markdown 回退渲染的站外链接由 `astro.config.mjs` 的 `rehypeDailyExternalLinks` 插件统一补 `target/rel`。
- **仅隐藏（不重新抓取）**：站点侧栏的「信息源筛选」面板（`SourcePanel`，标题固定为 `SOURCE_PANEL_TITLE = "信息源筛选"`；桌面侧栏默认收起、点击标题展开并记住选择，移动端收进原生 `<details>` 折叠区）可对单个源开关显隐，偏好保存在当前浏览器的 `localStorage`（`aidaily:*` 键），只影响本机，不跨设备、不影响抓取与他人；收起态显示「N 个源 · 全部显示 / 已隐藏 M」并提供「恢复全部」。展开后 6 个分组（GitHub 热榜 / AI 新闻 / 官方动态 / 论文 / Newsletter / 中文源）各自可独立展开/收起（`aria-expanded` / `aria-controls`，标题显示组内源数量，默认展开，切换源开关保持展开态）；作用域提示写明隐藏源与已读只立即过滤「全站热门」榜单与分组页列表，聚焦榜、分组卡片与每日摘要为构建期静态快照；展开状态记在本机 `aidaily:source-panel-open`。
- **信息源筛选作用范围**：隐藏源与已读状态只立即作用于 **React 实时列表**——首页的「全站热门 Top 10」（`TopBoard`，日榜与周榜共用同一份隐藏源与分组筛选）与分组页的列表（`FeedList`）；**首页「信息聚焦」榜（`FocusBoard`）、分组卡片（`GroupCards`）、首页「今日日报」卡（`DailyDigestCard`）与日报页均为构建期快照，不随隐藏源或已读状态变化**（聚焦榜条目行也不显示已读态）；日报页不渲染信息源筛选（`Sidebar` 的 `showSources={false}`）。侧栏/面板中的 `scopeHint` 会随页面说明这一范围，避免"隐藏了但卡片没变"的误解。
- 新增源前建议先本地 `npm run fetch` 确认端点与解析结果；`sources.yaml` 加载时会做结构校验（含 `site` 必填且为合法 http(s) URL），配置写错会直接非零退出并列出问题。

### 新增 RSS / Atom / RSSHub 源（零代码）

```yaml
- id: my-source            # 唯一 ID（出现在 item.sourceId 与 item.id 前缀）
  label: 我的源            # 展示名（页面与日报中显示）
  group: ai-news           # github | ai-news | official | papers | newsletter | cn
  type: rss                # rss | rsshub | json | html
  url: https://example.com/feed.xml   # 抓取端点
  site: https://example.com           # 必填：给用户点击的官网/榜单页（合法 http/https）
  enabled: true
  filterPreset: newsletter-recent   # 可选：引用顶部 filterPresets 预设
  filter:                           # 可选：源级覆盖
    maxAgeDays: 14
  heatMode: cumulative              # 可选：累计型热度（保留 heat/heatLabel，但 heatScore=null）
```

- `type: rss`：直接抓取并解析 RSS/Atom（`rss-parser`；`techmeme` 从描述中提取外链、`papers-cool` 把链接重写为 arXiv abs）。
- `type: rsshub`：RSSHub 路由；若设置了环境变量 `RSSHUB_BASE_URL`，请求域名会替换为自建实例（`url` 保留默认路由路径即可）。

### 新增 JSON / HTML 源

- `type: json`：内置结构的源（`hacker-news`、`hellogithub`、`hf-papers`、`alphaxiv`、`aihot`）有专用 adapter，位于 `scripts/lib/sources.ts`。其他 JSON 源走通用 `genericJsonAdapter`：
  - 列表默认从顶层数组或 `items` / `data` / `results` / `papers` / `hits` / `records` / `articles` 字段提取；
  - 可用 `fieldMap` 按点号路径映射字段：`title`、`url`、`heat`、`publishedAt`、`summary`、`heatLabel`（未配置时默认取同名 `title` / `url` / `heat` / `publishedAt` / `summary`；`heatLabel` 支持 `{heat}` 占位符，如 `"被引 {heat}"`）。
  - 结构特殊（嵌套、需要二次请求、链接重写等）则需在 `scripts/lib/sources.ts` 增加专用 adapter。
- `type: html`：需要解析逻辑，目前已在 `scripts/lib/sources.ts` 实现 `github-trending`、`trendshift`、`hotrepo`、`aibase`、`ai-bot` 五个解析器；新增其他 HTML 源需先补解析器，否则该源会被记为失败（`html 源 <id> 解析器未实现`）。
- **过滤配置**：
  - `filterPreset`：引用 `sources.yaml` 顶部 `filterPresets` 的预设名；
  - `filter`：源级配置，同名键覆盖预设；
  - 支持的键：
    - `maxAgeDays`：丢弃发布时间早于 N 天的条目；
    - `includeKeywords`：仅保留标题或摘要命中任一关键词的条目（ASCII 词按非字母数字边界匹配，大小写不敏感，不会把 mail/wait 当成 AI；中文等直接子串匹配）；
    - `excludeKeywords`：标题或摘要命中任一关键词即丢弃；
    - `skipUndated`：`true` 时丢弃没有 `publishedAt` 的条目。
- **热度模式**：`heatMode: cumulative`（源级配置，非 filter 键）用于累计点击/被引等累计型指标，详见上文「累计型热度」。

### 当前过滤预设与源（以 `sources.yaml` 为准）

`sources.yaml` 顶部定义六个过滤预设：

| 预设 | 规则 | 用于 |
|---|---|---|
| `ai-news-keywords` | `maxAgeDays: 14` + AI 关键词白名单（AI/LLM/GPT/OpenAI/Anthropic/Claude/模型/大模型/智能体/芯片/agent/transformer 等） | `hacker-news`、`techmeme`（综合科技源只留 AI 相关）；`meta-newsroom`（综合新闻，必须按 AI 关键词过滤） |
| `newsletter-recent` | `maxAgeDays: 21` | `tldr-ai`、`rundown-ai`、`bens-bites`、`the-neuron`、`techpresso`、`the-ai-report`、`mindstream`、`alphasignal`、`latent-space`（以及未启用的 `the-batch`） |
| `newsletter-weekly` | `maxAgeDays: 35`（周更源两期之间不被清空） | `import-ai` |
| `papers-recent` | `maxAgeDays: 14` | `hf-papers`、`alphaxiv`、`papers-cool`、`arxiv`（以及未启用的 `semantic-scholar`） |
| `cn-recent` | `maxAgeDays: 7`（不加关键词白名单，避免漏中文 AI 新闻） | `jiqizhixin`、`qbitai`、`aibase`、`ai-bot`；`aiguanchao` 复用其 7 天窗口并叠加中文 AI 白名单 |
| `official-recent` | `maxAgeDays: 30` | 官方博客 `elevenlabs-blog`、`ai2-blog`、`suno-blog`、`github-ai-ml` 与全部 14 个官方 YouTube 频道（以及未启用的 `x-openai`、`weibo-moonshot`、`bili-moonshot`）；高频官方源在源级用 `filter.maxAgeDays` 收窄（14/21 天），低频源放宽（45 天） |

其他源级 `filter` 覆盖：

- `aiguanchao`：在 `cn-recent` 基础上加中文 AI 关键词白名单（AI/人工智能/大模型/智能体/OpenAI/Claude/Gemini/DeepSeek/Qwen/豆包/多模态/算力/芯片/英伟达/具身智能/推理/训练/论文等）与 `excludeKeywords`（`CVE`、`RCE`、`IIS` 等），用于剔除综合 feed 里的纯漏洞公告与政务人事噪声（2026-12-19 实测：抓取 50 条 → 过滤后保留 15 条 AI 相关；刻意不排除"漏洞/补丁"以免误杀 AI 安全新闻）。
- `hellogithub`：`heatMode: cumulative`（累计点击）；`maxAgeDays: 30` + AI 关键词白名单（AI/大模型/模型/机器学习/深度学习/神经网络/强化学习/智能体/agent/LLM/GPT/OpenAI/Claude/ChatGPT/Gemini/DeepSeek/Qwen/通义/Kimi/开源模型/算力/芯片/具身/机器人/生成式/多模态），只保留 AI 相关项目（2026-12-20 实测：抓取 20 条 → 30 天窗口 + 关键词白名单后保留 5 条）。
- `hacker-news`：2026-12-20 实测给 Algolia URL 加 `hitsPerPage=50` 后抓取 30 条（原 20 条），但经 `ai-news-keywords` 过滤后仍为 6 条，无实际效果，已恢复原 URL `https://hn.algolia.com/api/v1/search?tags=front_page`。
- `aihot`、`marktechpost`：`maxAgeDays: 14`。
- 官方博客（`official` 分组）：`openai-news`（feed 1492 条 ~918KB，必须收窄）、`huggingface-blog` 用 `maxAgeDays: 14`；`anthropic-claude`、`google-deepmind`、`google-ai-blog`、`google-research`、`nvidia-blog`、`mistral-blog`、`aws-ml` 用 `21`；`microsoft-research`、`cursor-changelog`、`apple-ml` 等低频源放宽到 `45`；`meta-newsroom` 是综合新闻，用 `filterPreset: ai-news-keywords`；其余官方博客与全部官方 YouTube 频道用 `official-recent`（30 天）。
- 榜单类源（`github-trending`、`trendshift`、`hotrepo`）没有发布时间，不做 `maxAgeDays` 过滤。

### 当前源状态（以 `sources.yaml` 为准）

当前（2026-12-25）配置**启用 58 个**（原 27 个 + 新增官方 31 个），另有 **6 个未启用**，共 64 个；下方当轮数据仍为 2026-12-20 快照（27/27 全部 `ok`、共 473 条，仅作示例，随每次抓取变化）：

| 分组 | 来源（id / 类型 / 备注） |
|---|---|
| github（4） | GitHub Trending（`github-trending`, html）、Trendshift（`trendshift`, html）、HelloGitHub（`hellogithub`, json，`heatMode: cumulative` + 30 天 + AI 关键词白名单，当轮 5 条）、HotRepo（`hotrepo`, html，Nuxt SSR 内嵌榜单，热度=当日新增 star） |
| ai-news（5） | Hacker News（`hacker-news`, json，当轮 4 条）、Techmeme（`techmeme`, rss，从描述提取原文外链）、AIHOT（`aihot`, json，当轮 50 条）、AI观潮（`aiguanchao`, rss，中文 AI 白名单过滤，当轮 16 条）、MarkTechPost（`marktechpost`, rss） |
| official（31） | 17 个官网博客：OpenAI News（`openai-news`，14 天收窄）、Claude Blog（`anthropic-claude`，官方 feed，`anthropic.com/news/rss.xml` 为 404）、Google DeepMind（`google-deepmind`）、Google AI Blog（`google-ai-blog`）、Google Research（`google-research`）、Microsoft Research（`microsoft-research`，45 天）、NVIDIA Blog（`nvidia-blog`）、Meta Newsroom（`meta-newsroom`，`ai-news-keywords` 关键词过滤）、Mistral Blog（`mistral-blog`，响应头 `text/plain` 但内容是合法 RSS）、Hugging Face Blog（`huggingface-blog`，14 天收窄）、ElevenLabs Blog（`elevenlabs-blog`）、Cursor Changelog（`cursor-changelog`，45 天）、Apple ML Research（`apple-ml`，45 天）、AWS ML Blog（`aws-ml`）、Ai2 Blog（`ai2-blog`）、Suno Blog（`suno-blog`）、GitHub Blog · AI & ML（`github-ai-ml`）；14 个官方 YouTube 频道：OpenAI / Anthropic / Google DeepMind / Microsoft Research / NVIDIA / Hugging Face / Mistral / Cohere / Runway / ElevenLabs / Databricks / Figure / Suno / Qwen（`yt-openai` … `yt-qwen`）。YouTube 走频道 Atom RSS（`/feeds/videos.xml?channel_id=…`），条目链接为 `watch?v=` / `shorts/` 视频页，**无热度**、按发布时间排序；全部 31 个源在 2026-12-25 实测 HTTP 200 可解析且有过滤后条目（`fetch` 后状态以 `data/latest.json` 为准） |
| papers（4） | HF Daily Papers（`hf-papers`, json）、alphaXiv（`alphaxiv`, json）、Cool Papers（`papers-cool`, rss，链接重写到 arXiv，单源上限 30 条，当轮 47 条）、arXiv cs.AI（`arxiv`, rss/Atom API，`export.arxiv.org/api/query` 30 条，无热度） |
| newsletter（10） | TLDR AI（`tldr-ai`, rss）、The Rundown AI（`rundown-ai`, rss）、Ben's Bites（`bens-bites`, rss）、The Neuron（`the-neuron`, rss，Atom，约 70 万订阅）、Techpresso（`techpresso`, rss，beehiiv，约 80 万订阅）、The AI Report（`the-ai-report`, rss，beehiiv，原 AI Tool Report，约 40 万订阅）、Mindstream（`mindstream`, rss，约 22 万读者）、AlphaSignal（`alphasignal`, rss，约 20 万+ 订阅）、Latent Space（`latent-space`, rss，Substack，含 AINews 日报）、Import AI（`import-ai`, rss，Substack，周更） |
| cn（4） | 机器之心（`jiqizhixin`, rss，第三方知乎专栏镜像）、量子位（`qbitai`, rss）、AIBase（`aibase`, html）、AI工具集（`ai-bot`, html） |

当前 **未启用 6 个**（`enabled: false`）：

| id | 分组 / 类型 | 未启用原因与开启条件 |
|---|---|---|
| `newsminimalist` | ai-news / rss | `/rss` 与 `/rss.xml` 均 404；首页与 `/feed` 被 Vercel Security Checkpoint 429 拦截，暂无可验证的公开端点；找到可用端点并实测后再开启 |
| `semantic-scholar` | papers / json | 无 `S2_API_KEY` 时 `/paper/search` 与 `/paper/search/bulk` 均 429 Too Many Requests；adapter（`genericJsonAdapter`）与 `fieldMap` 已就绪（`citationCount → heat`、`heatLabel: "被引 {heat}"`），并已声明 `heatMode: cumulative`（被引不参与名次分）；配置免费 `S2_API_KEY` 后把 `enabled` 改为 `true` 即可（请求会自动带 `x-api-key`） |
| `the-batch` | newsletter / rsshub | 官方已无 RSS；走 RSSHub 路由 `/deeplearning/the-batch`，公共 `rsshub.app` 返回 403（Cloudflare 人机验证）；自建 RSSHub 并设置 `RSSHUB_BASE_URL` 后开启 |
| `x-openai` | official / rsshub | 2026-12-25 实测：公共 `rsshub.app` 的 `/twitter/user/OpenAI` 返回 404/403；RSSHub 路由需自建实例 + `TWITTER_AUTH_TOKEN`；Nitter（`nitter.net` 410）、xcancel（451 停服）均不可用；自建 RSSHub 并配置 `RSSHUB_BASE_URL` 与 `TWITTER_AUTH_TOKEN` 后开启 |
| `weibo-moonshot` | official / rsshub | 2026-12-25 实测：公共 `rsshub.app` 返回 403（Cloudflare）；需自建 RSSHub（微博路由有反爬，cookie 可选）后开启 |
| `bili-moonshot` | official / rsshub | 2026-12-25 实测：公共 `rsshub.app` 返回 403；需自建 RSSHub + Puppeteer（可能需 cookie）后开启 |

> 启用/未启用状态与原因以仓库内 `sources.yaml` 的注释与开关为准。

### 调研清单覆盖审计（2026-12-20）

两轮调研（原始记录：GitHub 热榜/AI 聚合/论文/Newsletter/中文源共核验 70+ 站点、淘汰 18 个）与当前 `sources.yaml` 对照结果：

**已接入并启用（27）**：GitHub 类 GitHub Trending、Trendshift、HotRepo、HelloGitHub；AI 新闻 Hacker News、Techmeme、MarkTechPost、AIHOT、AI观潮；论文 HF Daily Papers、alphaXiv、Cool Papers、arXiv；Newsletter The Rundown AI、TLDR AI、Ben's Bites 及本轮补入的 The Neuron、Techpresso、The AI Report、Mindstream、AlphaSignal、Latent Space、Import AI；中文源 机器之心、量子位、AIBase、AI工具集（调研清单中的中文头部站已全部覆盖）。

**已配置但关闭（3）**：News Minimalist（404/429）、Semantic Scholar（无 `S2_API_KEY` 时 429）、The Batch（官方无 RSS，公共 RSSHub 403），原因见上表。

**调研过但未接入（附原因）**：

| 类别 | 站点 | 未接入原因（2026-12-20 实测/核实） |
|---|---|---|
| Newsletter | Superhuman AI、AI Breakfast | 未找到公开 RSS（`/feed`、`/rss`、Substack/beehiiv 常见路径均 404）；仅官网/邮件订阅 |
| Newsletter | Smol AI News | `https://news.smol.ai/rss.xml` 返回 200，但最新条目停在 2026-09-09，已停更 |
| Newsletter | Last Week in AI | `lastweekinai.substack.com/feed` 可用，但订阅约 4 万、周更且偶发延期，量级低于已接入项，暂不纳入 |
| AI 聚合 | Kagi News | `news.kagi.com/rss` 404，未找到公开 feed（网页/客户端为主） |
| AI 聚合 | GenAI.Works、InBrief、There's An AI For That | 社区/目录站或未找到公开 RSS（`inbrief.info/rss.xml`、`theresanaiforthat.com/feed/` 均 404/403），非每日资讯 feed |
| 综合/多视角 | Particle News、Boring Report、Brutalist Report、Ground News | 移动 App 或综合新闻（非 AI 垂直），无可用公开 RSS |
| 论文 | paperswithcode.co | 无 RSS/JSON API（`/feed.xml` 404），且是 SOTA 榜/论文-代码目录而非每日资讯流 |
| 论文 | Emergent Mind、Paper Digest | 流量连续下行（-24% / -52%），且非每日 feed 型入口 |
| GitHub 热榜 | tophub.today | 网页 HTML 有 Cloudflare 防护、API 属独立付费平台；其 GitHub 榜与 GitHub Trending/Trendshift 重叠 |
| GitHub 热榜 | GitHubDaily、star-history.com、OpenDigger、EvanLi/Github-Ranking、开源序、掘金 GitHub 热榜、百度开发者 | 无 feed（X/公众号/图文）、工具站、累计总榜（非当日增量）或搜索页，不是可持续抓取的日更信号 |
| 工具目录 | Toolify.ai、Product Hunt AI | 工具目录（`toolify.ai/feed` 403），非资讯聚合 |
| 自部署工具 | TrendRadar | 是聚合器程序（需自行部署/推送），不是单一信源 |
| 问答工具 | Consensus、SciSpace、Elicit | 属论文问答/综述工具，类别不符 |

**已淘汰不再收录**（调研结论）：OSS Insight（2026-12-04 关停）、paperswithcode.com 原站（301 至 HF）、Gitstar Ranking 原版（停服）、GrowingGit/GitHub-Chinese-Top-Charts（删库 404）、Futurepedia / TopAI.tools（流量崩塌）、smartin.ai（域名出售）、AIcyclopedia（转型）、gitstar.top（不可达）、hot.eeeun.com（榜单被 spam 污染）、OpenGithub open.itc.cn（互赞涨星不中立）、arxiv-sanity 原版（停维护）。

### 官方源与社交账号调研（2026-12-25）

针对「AI 公司官网 + 官方社交账号」的补充调研（2026-12-25 逐源实测 feed，落地结果如下）：

**已接入并启用（31）**：

- **官网博客 17 个**：OpenAI News、Claude Blog、Google DeepMind、Google AI Blog、Google Research、Microsoft Research、NVIDIA Blog、Meta Newsroom（`ai-news-keywords` 关键词过滤）、Mistral Blog、Hugging Face Blog、ElevenLabs Blog、Cursor Changelog、Apple ML Research、AWS ML Blog、Ai2 Blog、Suno Blog、GitHub Blog · AI & ML。
- **官方 YouTube 频道 14 个**：OpenAI、Anthropic、Google DeepMind、Microsoft Research、NVIDIA、Hugging Face、Mistral、Cohere、Runway、ElevenLabs、Databricks、Figure、Suno、Qwen；走频道 Atom RSS（`/feeds/videos.xml?channel_id=…`），无热度、按发布时间排序。

**已配置但关闭（3）**：`x-openai`、`weibo-moonshot`、`bili-moonshot`（公共 `rsshub.app` 403/404 或需自建实例 + 鉴权，原因与开启条件见上表）。

**只有 HTML、无可用官方 feed（未接入）**：

| 站点 | 未接入原因（2026-12-25 实测） |
|---|---|
| xAI | 站点 403，无公开 feed |
| Cohere、Perplexity、Scale、Figure、Runway、Databricks、Stability | 官网博客为 HTML-only，无 RSS/Atom feed（Cohere、Figure、Runway、Databricks 改用官方 YouTube 频道接入） |
| Meta AI | 全路径 400 |
| Microsoft AI | feed 为空 |

**中国公司（无官方博客 feed，未接入）**：DeepSeek、智谱、MiniMax、字节 Seed、百度 ERNIE、腾讯混元、Kimi、上海 AI Lab、ModelScope、BAAI 均未找到可用官方博客 feed；Qwen 的 GitHub 博客自 2025-09 停更，改用官方 YouTube 频道（`yt-qwen`）接入。

**社交平台结论**：

- YouTube：频道 Atom RSS（`/feeds/videos.xml?channel_id=`）可直接解析，已批量接入 14 个频道。
- X / Twitter：Nitter（`nitter.net` 410）、xcancel（451 停服）均不可用；公共 `rsshub.app` 404/403，RSSHub 路由需自建实例 + `TWITTER_AUTH_TOKEN`。
- 微博 / 微信公众号 / 知乎 / B站：需自建 RSSHub，且部分路由需 cookie 或 Puppeteer。
- LinkedIn / Instagram / Facebook：不可抓（登录墙 / 反爬），不接入。
- Bluesky：覆盖极窄（仅 ElevenLabs、Replicate 等低频账号），暂不接入。

### 自建 RSSHub（可选）

公共 `rsshub.app` 实例对 GitHub Actions 出口 IP 常返回 403。需要 `type: rsshub` 的源（如 The Batch）时，自建实例并把地址填入 `RSSHUB_BASE_URL`；官方社交源（`x-openai`、`weibo-moonshot`、`bili-moonshot`）同样依赖自建 RSSHub，其中 X 另需 `TWITTER_AUTH_TOKEN`：

```powershell
docker run -d --name rsshub -p 1200:1200 diygod/rsshub
```

本地填 `RSSHUB_BASE_URL=http://localhost:1200`，云端填实例的公网地址（GitHub Actions 需可访问）。

> 启用 AI 摘要还需 `sources.yaml` 的 `daily.aiSummary.enabled: true`（当前已为 `true`），与环境变量 `ENABLE_AI_SUMMARY` 同时满足才会调用 LLM；`daily.topPerGroup` 当前为 `10`（每组取前 10 条生成逐条摘要与日报正文，今日要点每组取前 2 条且优先不同源）。

## AI 摘要配置（可选）

不配置任何变量时，`npm run daily` 只做纯标题聚合（日报条目仍会截断摘要与转义），不影响抓取与站点。

### 云端（GitHub Actions Secrets）

仓库当前**未配置** `ENABLE_AI_SUMMARY` / `LLM_*` Secrets，因此 CI（`fetch.yml`）生成的日报不含 `## 今日概要` 与逐条 AI 摘要，`data/latest.json` 中 `summarySource === "ai"` 为 0 条；站点在 AI 概要缺失时按分组与要点确定性整理摘要回退（展示「根据本期分组与要点数据整理」）。需要 CI 生成 AI 内容时，在仓库 **Settings → Secrets and variables → Actions** 添加：

| Secret | 说明 |
|---|---|
| `ENABLE_AI_SUMMARY` | `1` 或 `true` 启用（大小写不敏感）；其他值（或未设置）关闭 |
| `LLM_BASE_URL` | OpenAI 兼容端点；当前实测 `https://ai.furry.vg/v1`（furryvg-nim） |
| `LLM_API_KEY` | API key；未设置时 workflow 与本地都会回退读取 `FURRYVG_NIM_API_KEY` |
| `LLM_MODEL` | 模型名；当前实测 `z-ai/glm-5.3-flash` |
| `RSSHUB_BASE_URL` | 可选，自建 RSSHub 实例地址（`fetch` 步骤使用） |
| `S2_API_KEY` | 可选，Semantic Scholar 免费 API key（开启该源时由 `fetch` 步骤使用） |

### 本地

复制 `.env.example` 为 `.env`（已被 `.gitignore` 忽略）并填写；`npm run fetch` 与 `npm run daily` 都会自动读取项目根目录的 `.env`（不覆盖已存在的环境变量）。本机 `.env` 配好时，手动运行 `npm run daily` 会生成 AI 概要与逐条摘要并回写 `data/`（`.env` 不入库，CI 也不会读取本机 `.env`）。也可直接用 PowerShell 环境变量（`LLM_API_KEY` 或 `FURRYVG_NIM_API_KEY` 任一即可）：

```powershell
$env:ENABLE_AI_SUMMARY = '1'
$env:LLM_BASE_URL = 'https://ai.furry.vg/v1'
$env:LLM_API_KEY = '<你的 key>'   # 或保留本机已设置的 $env:FURRYVG_NIM_API_KEY
$env:LLM_MODEL = 'z-ai/glm-5.3-flash'
npm run daily
```

> `z-ai/glm-5.3-flash` 是 reasoning 模型：响应会先消耗一部分 `max_tokens` 输出 `reasoning_content`（仅用于诊断，不当作摘要）。`scripts/lib/ai-summary.ts` 已为逐条摘要预留 `max(800, 条目数×200)`（上限 6000）、今日概要预留 4000。

### 行为说明（与 `scripts/generate-daily.ts` / `scripts/lib/ai-summary.ts` 一致）

- **逐条摘要**：每组按排序（`heatScore` 降序 → `publishedAt` 降序 → `id`）取前 `topPerGroup` 条中 `summary` 为空且缓存未命中的条目，每组一次批量 LLM 调用，返回 JSON 数组 `[{"index":1,"summary":"..."}]`；要求条数齐全、每条 ≤60 字，才回填 `summary` 并标 `summarySource: "ai"`。**已有原文摘要的条目不覆盖**（保留原文并标 `summarySource: "feed"`）；已是 `summarySource: "ai"` 的条目在后续运行中保持 `ai`，不会被改标。
- **今日概要**：一次调用基于今日要点（每组前 2 条，优先不同源）的标题与来源生成 2-3 句完整的中文句子（提示词要求约 120-220 字、每句以句号/问号/叹号结束、不写 Markdown 标题或列表），写入 `docs/daily/YYYY-MM-DD.md` 的 `## 今日概要` 节（生成失败则省略该节）。输出经纯函数 `clampOverviewAtSentenceBoundary(text, 240)`（`scripts/lib/text.ts`）清洗与裁剪：不超过 240 字原样返回；超长时裁到上限内最后一个句末标点（。！？；!?;，含紧跟的引号/括号）保持整句；无句末标点时按最后一个逗号/顿号收束并补「。」；连逗号都没有则保留整段——**绝不再从句子中间截断并追加 `…`**。保留 ≥20 字的最短校验（过短会重试）。
- **缓存**：`data/ai-cache.json` 结构为 `{ [itemId]: summary, overview: { date, text } }`；命中缓存的条目/当天概要不再重复调用 LLM，缓存文件随 `data/` 一起提交。
- **防编造约束**：Prompt 要求仅依据给定标题与来源撰写，不得补充标题中未出现的事实、数字或结论，不确定时使用中性表述。
- **回写数据**：条目 AI 摘要会写回 `data/latest.json` 与当天归档（只更新 `summary` / `summarySource`），前端条目列表即可显示 AI 摘要；"今日概要"仅在每日 Markdown 中（站点日报页与首页日报卡展示，若该期生成了该节）。
- **失败降级**：缺配置、超时（单次请求 60s，失败重试 1 次）、HTTP 错误或解析失败时跳过 AI 部分，保留原文摘要与纯标题聚合；AI 环节任何异常都不会中断日报生成。Actions 中 `daily` 步骤失败不阻断已抓数据的提交。

## 每日 Markdown 日报与前端展示

### Markdown 日报（`docs/daily/YYYY-MM-DD.md`）

- 由 `npm run daily` 生成，日期取**生成时 Asia/Shanghai 当天日期**；每次运行覆盖写当天文件（当天归档 `data/YYYY-MM-DD.json` 与 `docs/daily/<date>.md` 均被当日最新快照覆盖），历史日期文件保留，以归档为准。当前仓库最新一期为 `2026-12-20`（473 条 / 27 源），由 CI（`fetch.yml`）生成；仓库未配置 `ENABLE_AI_SUMMARY` / `LLM_*` Secrets，因此该期不含 `## 今日概要` 与逐条 AI 摘要，`data/latest.json` 中 `summarySource === "ai"` 为 0 条。`2026-12-19`（354 条）作为前一日历史快照保留。
- 结构：标题 `# AI 日报 · YYYY-MM-DD`、统计行（共 N 条 / 来自 M 个源 / 抓取于 …（UTC+8））、可选的 `## 今日概要`（仅启用 AI 摘要并生成成功时出现）、`## 🔥 今日要点`、六个分组（GitHub 热榜 / AI 新闻 / 官方动态 / 论文 / Newsletter / 中文源），每组列 `topPerGroup` 条并以 `> 本组共 N 条，完整列表见站点 /group/<id>/` 结尾。
- **今日要点**：每组按其排序取前 2 条，跨组拼接；若某组前两条同源，则第 2 条改为该组下一个不同源的条目（没有则保留原第 2 条）。累计型源条目没有 `heatScore`，在组内按发布时间参与排序。
- **摘要截断与转义**：
  - 条目摘要（`—` 后文本）在写入 Markdown 前先用 `cleanSummaryText` 清洗，再用 `truncateAtBoundary` 截断到约 **150 字**（`SUMMARY_MAX_CHARACTERS = 150`）：超长时优先在标点/空白处断句（断点不早于上限的 60%），去掉结尾标点后追加 `…`；`items[].summary` 保持原样（前端列表自行 clamp，AI 摘要另有 ≤60 字上限）。
  - 标题、摘要、热度文案、来源名都经 `escapeMarkdown` 转义（反斜杠、方括号、圆括号、尖括号、`*`、`_`、反引号、`#`、`|`、`!`、`&` 等 Markdown/HTML 特殊字符）；链接只允许 http(s)（非 http(s) URL 只输出加粗纯文本标题，含括号/空白的 URL 用 `<url>` 包裹）；今日概要同样做 Markdown 转义。
  - AI 生成的"今日概要"若存在（本机 `.env` 配好并手动运行 `npm run daily` 时）会写入 `## 今日概要` 节并在日报页顶部优先展示；`data/latest.json` 中 `summarySource === "ai"` 的条目会显示 `AI` 小标。当前仓库 `2026-12-20` 期由 CI 生成且未配置 LLM Secrets，不含该节与逐条 AI 摘要，日报页顶部改为由分组与要点确定性整理的总览卡（标注「根据本期分组与要点数据整理」）。

### 前端日报页（`/daily/`、`/daily/[date]/`）

- `/daily/` 展示最新一期日报，`/daily/YYYY-MM-DD/` 为每个历史日期生成静态页（`getStaticPaths` 来自 `docs/daily/*.md` 日期列表，最新在前）。页头含面包屑、标题与上一期/下一期导航，并新增传播行（H1 与上一期/下一期行下方）：`复制本期链接` 按钮（`navigator.clipboard.writeText` → 失败回退 `document.execCommand("copy")` → 仍失败显示「复制失败，请手动复制地址栏链接」；成功状态「已复制本期链接」约 2 秒后恢复）、支持时显示 `分享` 按钮（`navigator.share` 且 `window.isSecureContext`，水合后才出现；用户取消 `AbortError` 不报错）与 `RSS 订阅` 链接（站内 `/rss.xml`）；复制的是永久链接：日报页 `/daily/<date>/`、`/daily/` 聚合页指向最新一期 `/daily/<latest>/`、首页 `/`，点击时才读取 `location`，首屏 HTML 不含动态值；状态文本带 `role="status" aria-live="polite"`。
- `src/lib/daily-document.ts` 在构建期把 Markdown 解析为结构化文档（`src/lib/daily-docs.ts` 按需读取原始 Markdown）：
  - **顶部「本期总览」卡**（`DailyOverviewCard.astro` + `src/lib/daily-overview.ts`）：文档自带 `## 今日概要` 时优先展示（`source: "overview"`）；缺失时（当前 CI 生成的 `2026-12-20` 期即如此）由 `generateDailyOverview` 用统计行、分组条数与今日要点确定性拼出 2-3 句（`source: "generated"`，标注「根据本期分组与要点数据整理」，每句以「。」结尾、不用省略号）；`doc.unknown` 或无可用数据时整卡不渲染。卡片集中呈现叙述性摘要、本期条目 / 信息来源 / 覆盖分组、各组条数与占比（点击进入分组）及抓取时间；卡内「检查站点是否已发布新构建」刷新按钮复用 `useFeedRefresh(generatedAt, { watchVisibility: false })`（静默可见性检查只由顶栏负责），不暗示重新生成总结。页面顶部的 `## 今日概要` 节只在有 AI 概要时出现；
  - **今日要点**（排名徽章、标题、摘要、来源、相对时间、热度徽章，以及 +N 源合并提示；来源名可点官网；匹配到 feed 条目但没有发布时间的显示「未注明时间」小标）；
  - **6 个分组条目**：组标题 + 条数 + 「进入 {分组}」跳转链接；组内条目不足全量时再显示「本组共 N 条，查看完整列表」链接；条目来源名可点官网；
  - **上一期 / 下一期**：上一期指向更早一期，下一期指向更新一期；顶部与日报末尾底部导航均有（含「回到顶部」）。
  - **右栏（lg 及以上）**：**本期目录**（页内锚点：本期总览 `#daily-overview`、今日要点 `#daily-highlights`、各分组 `#daily-section-N`，不再重复本期数字；本期数字只由「本期总览」卡呈现）+ 历史日报（最近 30 期，当前页不在其中时补入）；移动端历史日报收进折叠面板；
  - 条目会按规范化 URL 从构建期 `latest.json` 的 `feed.items` 回填来源、分组、`publishedAt`、`matchedSources`、`heatLabel`、`heatScore`，未匹配到的条目仍按 Markdown 内容展示；
  - **解析失败回退**：结构无法识别（没有可识别的要点/分组条目，`unknown=true`）时不白屏，改由 Astro 渲染原始 Markdown，并经 `astro.config.mjs` 中的 `rehype-sanitize` 白名单净化（脚本、iframe、style、图片、表单等被剔除，链接仅允许 http(s)/mailto/相对路径）；净化后再由 `rehypeDailyExternalLinks` 给站外链接补 `target="_blank" rel="noopener noreferrer"`，`## 今日概要` 段落另做导语样式标记。
- **首页「今日日报」卡**（`DailyDigestCard.astro` + `src/lib/daily-summary.ts`）：取 `docs/daily/` 最新一期，复用 `parseDailyDocument` 解析后只保留日期、统计行、概要（`resolveDailyOverview`：AI「今日概要」优先，缺失时确定性生成并标注「根据本期分组与要点数据整理」）与前 3 条要点（`daily-summary.ts` 只做裁剪，解析规则统一在 `daily-document.ts`）；卡片显示日期、统计行（≥sm）、概要（2 行截断）与要点，**要点标题直达原文、来源可点官网**，提供「复制本期链接」与「RSS 订阅」传播操作，右上角「查看完整日报」单独可点（移动端也可见）；**移动端精简为最多 2 条要点**（第 3 条起 `sm:` 以上才显示），来源标签小屏隐藏；卡片本身不再是单一链接。

## 前端界面与交互

- **聚焦页 / 首页**：首屏定位为 H1 `今日 AI 与开源热点`、眉题 `AI 日报 · 每 2 小时更新`、副标题 `跨 N 个来源聚合的 M 条内容 · 按分组看全部，点开直达原文`（数字动态插值，`<title>今日 AI 与开源热点 · AI 日报</title>`）；`Layout` 默认 description / `SITE_DESCRIPTION` / RSS `CHANNEL_DESCRIPTION` 统一为 `聚合 GitHub 热榜、AI 新闻、官方动态、论文、Newsletter 与中文源，按热度排序并直达原文；可订阅 RSS。`。内容流：顶部 masthead（日期与本期数字）→ **「信息聚焦」**（`FocusBoard`，默认今日，见下）→「今日日报」卡 → **「全站热门 Top 10」**（`TopBoard`）→「按分组浏览」6 张入口卡 → `<xl` 折叠区（怎么用 / 数据说明与来源统计 / 信息源筛选）。Top 榜标题区新增「日榜 | 周榜」分段切换（`BoardPeriodSwitch`，两枚 `aria-pressed` 按钮组成的分段控件，默认日榜；左右方向键可切换并移动焦点，移动端 40px / 桌面 32px，悬停提示各榜排序口径）：
  - **日榜**：行为与文案不变——标题带「按热度」徽标，候选范围没有 `heatScore` 时额外显示「按最新」徽标并退化为按发布时间排序；标题下方**常显一行说明**（每条内容先在自己来源内按热度排名计分——第 1 名 100 分、第 2 名 90 分…——再按分数从高到低排；右侧徽章是各来源自己的原始热度，不同来源的数字不能直接比较；累计型数字不参与计分；末尾补全计分范围「Newsletter 与中文源暂未提供排名分，不进入按热度榜；把分组切到这两组时会改为按发布时间排列。」）；条目底部热度条宽度直接取 `heatScore`（0-100，无分值不画）。
  - **周榜数据**：来自 `data/YYYY-MM-DD.json` 近 7 天归档，构建期由 `src/pages/index.astro` 调用 `loadWeeklyBoard()`（`src/lib/weekly-archives.ts`，仅服务端）读取文件名匹配 `^\d{4}-\d{2}-\d{2}\.json$` 的归档，经纯函数 `buildWeeklyBoard()`（`src/lib/weekly-board.ts`）汇总后作为 `weekly` prop 传入；不新增抓取协议或 data 文件，目录缺失 / 坏 JSON / 非法日期文件跳过而不中断构建。以最新归档日期为锚点取闭区间 `[anchorDate - 6 天, anchorDate]` 的实际归档（缺失日期跳过，`days` 升序）；同 URL 跨天合并为一条，`daysOn` 为出现过的归档天数（按日期去重），每天沿用同一套源内名次分累加为 `totalScore`（仅数值 `heatScore` 累加，`null` 不计也不当 0；`scoredDays` 为有数值分的天数，`bestScore` 为单日最高分）；代表字段（标题、来源、原始热度文案、摘要、发布时间等）取窗口内最后一次出现；排序 tie-break 为「有计分天优先 → `totalScore` 降序 → `daysOn` 降序 → `bestScore` 降序（`null` 最后）→ `publishedAt` 降序（无时间最后）→ `id` 升序」，从未计分条目仍保留在候选池、排在计分条目之后按发布时间倒序；再按代表 `sourceId` 每源取周榜排序前 12 条构成候选池并全局排序，页面渲染前 10。
  - **周榜展示**：条目元信息行显示「上榜 N 天」小标（悬停说明归档中出现天数），右侧主徽章为「累计 N 分」（悬停说明累计分、计分天数与每日计分规则）或「未计分」；原始热度徽章改为次要样式排在主徽章下方（悬停说明与周榜累计分无关、不同来源不可直接比较）；列表表头右侧为「累计分」；条目底部热度条宽度为 `totalScore / 周榜候选池最高累计分`（分母固定为整张候选池，不随分组 / 隐藏源变化，切筛选时条长不跳；未计分不画条）。
  - **周榜说明与空态**：说明行在「近 7 天」胶囊后切换为周榜口径（同一条内容每天在来源内按排名计分、多天出现累加、按累计分排序、上榜天数、原始热度与累计分不可直接比较、累计型不计分、细条为累计分相对最高累计分的比例；末尾追加「Newsletter 与中文源暂未提供排名分，不计入累计分。」）；归档天数不足 7 天时胶囊如实标为「近 7 天 · 已有 N 天」，满 7 天只写「近 7 天」，标题徽标为「周榜 · 近 N 天」（无归档为「周榜」）；当前范围有内容但全部未计分时显示「按最新」徽标（悬停说明已按发布时间排列）。两种空态：无任何可用归档时显示「还没有可用的归档，周榜暂时为空」与说明及「查看日榜」按钮；当前分组 / 隐藏源范围内无内容时显示遮眼图标空态（隐藏源时提供「恢复全部」）。
  - **联动**：日榜与周榜共用同一份分组 chips（全部 / GitHub / 新闻 / 官方 / 论文 / Newsletter / 中文）、信息源隐藏筛选与未读标记，切换周期时保留分组与隐藏源筛选。分组卡片（`GroupCards`）常显「查看全部 N 条 →」，无热度组显示「按最新」。
  - **聚焦数据（信息聚焦）**：纯函数 `src/lib/focus.ts`（桶文件，重导出 `focus-types` / `focus-url` / `focus-tokens` / `focus-cluster` / `focus-score` / `focus-board`；公共 API `buildFocusBoard` / `buildFocusBoards` / `selectFocusArchiveDates`）与构建期读取器 `src/lib/focus-archives.ts`（`loadFocusBoards`，经 `src/lib/archive-files.ts` 读取 `data/YYYY-MM-DD.json` 并透传顶层 `generatedAt`，坏 JSON / 非法日期 / 缺目录跳过不抛错）。窗口按周期取闭区间 1 / 7 / 30 天（daily / weekly / monthly，`FOCUS_WINDOW_DAYS`），锚点取最新合法归档日期；**日界**以锚点归档的 `generatedAt`（仅接受可解析 ISO 字符串）为基准，缺失或非法时回退东八区当日 23:59:59.999；daily 只取最新归档日，`official` / `newsletter` / `cn` 需 `publishedAt` 可解析、不晚于日界且距日界 ≤ 48h，`github` / `ai-news` / `papers` 全收（无时间也收）；weekly / monthly 收窗口内全部合法条目（非空 `sourceId`、字符串 `title`、非空 `url`）；`anchorDate` 合法但窗口内无归档时返回空榜（`anchorDate: ""`、`days: []`）。同规范化 URL 跨天跨源合并为 unit（来源含 `matchedSources`；`normalizeFocusUrl` 是 `scripts/lib/url.ts` `normalizeUrl` 的超集，另做 searchParams 排序、去 hash、YouTube 归一，有 parity 测试锁定）；official 组按厂商归一机构（官网 / YouTube / X / 微博 / B 站算 1 家）；标题近重复按三路取最大相似度 ≥ 0.6 并查集合并（URL 单元内任一条目标题命中即可）：ASCII 词 ∪ CJK bigram 合并集 Jaccard、ASCII 词路径（各 ≥ 3 词且交集 ≥ 2）、CJK bigram 路径（各 ≥ 3 且交集 ≥ 3）；双方数字 / 版本 token（如 5.6 vs 5.7）均非空且无交集时直接判不相似；允许同来源、同厂商（官网 + YouTube）合并，仅排除 `github` 组、发布时间相差 > 3 天（缺时间要求归档日有交集）；聚类只对文档频率不超过 `max(MIN_TOKEN_DOCUMENT_FREQUENCY, floor(unit 数 × TOKEN_DOCUMENT_FREQUENCY_RATIO))`（即 max(400, 0.25 × unit 数)）的 token 展开 posting 配对，避免高频词拖慢聚类又不漏掉小规模归档的常见词；按 posting 插入顺序遍历并查集（先 `findRoot` 再 `canMergeUnits` 再 `union`）。聚焦分 0–130 = 热度 `(最高 heatScore ?? 0) × 0.6`（0–60）+ 共现 `(sourceCount - 1) × 10` 封顶 30 + 持续（weekly/monthly 按**有排名分的在榜天数** `scoredDays`，每多 1 天 +4，封顶 20；日榜恒 0）+ 首发（簇内含官方动态与非官方分组来源时 10 分，按簇判定）+ 时效（daily/weekly：以归档 `generatedAt` 为基准，24h 内 10 分，之后每超 24h 减 3 分（`ceil`），未注明 / 不可解析 / 晚于日界不计分，月榜恒 0）；入选理由固定顺序 `multi-source` / `top-of-source` / `persistent` / `official-first` / `fresh`（`persistent` 仅 `period !== "daily"` 且 `scoredDays >= 2`；`fresh` 仅真实时间戳且时效满 10 分）；相关报道 `related` 按机构聚合（`orgId`，有该机构其他 unit 时取 `compareRelatedUnits` 最优 unit 并带 `title` / `url` / `group`，否则仅同链接以 `null` 占位；有标题/链接在前、仅同链接在后按 `sourceId` 升序，最多 8 条，`relatedTotal = sourceCount - 1` 不截断）；配额**不设每组保底**，只收聚焦分 ≥ `MIN_FOCUS_SCORE`（30）的条目，Pass 2 按「每组 ≤ 3、同 `sourceId` ≤ 2」补满 `FOCUS_BOARD_SIZE`（daily 8 / weekly 10 / monthly 12），未满依次 Pass 3a 放宽组上限（仍守同源 ≤ 2）、Pass 3b 放宽 `sourceId` 上限，达标不足时不补低分条目，最终按聚焦分降序 → `publishedAt` 降序（null 最后）→ `id` 升序。
- **左栏「信息源筛选」（`SourcePanel`，标题固定 `SOURCE_PANEL_TITLE = "信息源筛选"`）**：桌面侧栏默认收起，标题按钮（`aria-expanded` / `aria-controls`，支持 Enter/Space）显示「信息源筛选」+ 摘要「N 个源 · 全部显示 / 已隐藏 M」+ 旋转箭头；有隐藏项时收起态头部也提供「恢复全部」。展开后显示 `scopeHint` 作用范围说明与按组分布的源列表（状态点、沿用徽章、警告图标、条目数、Switch）；**6 个分组各自可独立展开/收起**（标题按钮带 `aria-expanded` / `aria-controls` 与组内源数量，默认展开，切换源开关保持展开态）。来源名在 `site` 合法时是官网外链（新窗口，带 ↗ 图标），否则纯文本。展开状态记忆在本机 `aidaily:source-panel-open`（`useSyncExternalStore`，SSR 安全地默认收起）；监听 `aidaily:open-source-panel` 事件后打开并滚动定位到面板（仅当前可见实例响应）。
- **右栏（xl 及以上，`OverviewRail`）**：数据概况（`SnapshotStats`：本期条目、正常来源、最热条目（标题与来源官网外链）、抓取于时间）→ 失败源（`FailedSources`，仅当有失败源时出现；标题「这些来源这次没抓到新内容」，源名可点官网，stale 显示「沿用上次」，底部提供按钮「打开信息源筛选 →」打开并定位面板）→ 数据说明（`SourceCredibility`：4 条摘要 + `<details>`「展开完整说明 / 收起完整说明」：计分、排序、原始热度与累计型、过滤与截断、归档）→ 怎么用（`UsageTips`：5 条提示，含右上角「刷新」）→ 各来源条目数图表（`HeatChart`，`各来源条目数 · 前 8`，Y 轴来源名与 Tooltip 可点官网，失败/沿用条灰化）。小于 xl 时顶部显示紧凑快照条，「数据说明」「怎么用」与「信息源筛选」收进折叠区：`UsageTips` 支持 `variant="panel" | "list"`（默认 `panel`），`<xl` 首页折叠区新增 `<details>`「怎么用」，内为 `<UsageTips variant="list" />`，任意宽度只出现一份且 5 条文案不变。
- **条目行（`ItemRow`）**：来源色点与名称（`sourceSite` 合法时为官网外链，带 ↗ 图标与新窗口 `title`，否则纯文本）、`+N 源`（悬停显示同时收录的来源）、相对时间（悬停显示完整 UTC+8 时间）或「未注明时间」小标、热度徽章（悬停说明：无 `heatScore` 时为"该来源没有排名分数（如累计型指标），只展示原始热度"，有分时为"该来源自己的原始热度指标，不同来源不可直接比较"）、标题末尾外链 ↗ 图标、AI 摘要标签（`summarySource === "ai"` 时显示 `AI` 小标）、已读条目淡化。
- **分组页**：完整列表支持「热度优先 / 最新优先」排序（无任何 `heatScore` 时热度项禁用并说明原因「本组来源暂未提供热度数据，无法按热度排序」，列表上方也提示已按发布时间排列）、全部/未读筛选、标题/摘要搜索（搜索框 `aria-label="搜索标题或摘要"`）、信息源筛选联动；搜索 / 「只看未读」/ 隐藏来源生效时，列表上方以 `role="status" aria-live="polite"` 实时显示「显示 N / 共 M 条 · 搜索「x」/ 只看未读 / 已隐藏 K 个来源」，搜索或未读生效时提供「清空筛选」；无结果空态按原因给「清空搜索 / 查看全部条目 / 恢复全部来源」按钮（隐藏源时另有「恢复全部」文字按钮）；条目数 >120 时 SSR 先直出前 24 条，水合后切虚拟滚动（Newsletter 173 条仍走虚拟列表）。
- **全站页脚**：信息条（源数量、抓取于时间（UTC+8）、GitHub Actions 每 2 小时自动更新且可点右上角「刷新」检查、排名说明「每个来源内先按热度计分，再合并排序」、偏好仅存本地、「关于本站」→ 站内 `/about/`、「GitHub 开源仓库」→ 站外仓库、「RSS 订阅」→ 站内 `/rss.xml`）+ 可展开的「数据说明」（热度与排名、去重、过滤、归档）；**唯一站外链接是 GitHub 仓库**（`target="_blank" rel="noopener noreferrer"`）。
- **全站搜索页（`/search/`）**：见上文「全站搜索（`/search/`）」；页面沿用 Layout / Header / Sidebar（`showSources={false}`，不渲染信息源筛选），结果行样式与已读状态与全站一致。
- **移动端**：sticky 区域只含 56px 顶栏 + 横向滚动分组导航（共 ≈105px，过期提示条在其外随页面滚走）；顶栏按钮统一为 40×40 触控目标（搜索图标、`RefreshButton`、`ThemeToggle` 均为 40×40，`sm:` 起收回 32px；桌面顶栏保留「每日摘要」文字入口），分段选择器 / 排序与筛选控件高 40px（桌面 32px）；分组导航为横向滚动条（分组胶囊当前项 `surface-3` 底、其余 `surface-2` hover，高度 40px，含「搜索」项），加载/缩放时自动把当前所在项滚动到可视区中间；首页日报卡精简为 2 条要点；<xl 首页折叠区包含「怎么用」（`<details>` + `UsageTips variant="list"`）；聚焦页 / 首页与分组页的「信息源筛选」收进原生 `<details>` 折叠面板（标题「信息源筛选（N 个源）」，内部 `collapsible={false}`，不重复标题与箭头，显示「已隐藏 N 个源」+ 恢复全部 + 作用域提示；日报页与搜索页不渲染信息源筛选）；条目行与来源名外链在移动端同样可用。
- **主题与滚动**：默认深色（`#010102` canvas），浅色按 DESIGN.md 的 inverse 表面阶梯反转（`#ffffff` canvas + `surface-1..4` 灰阶），两套 token 均由 `src/styles/global.css` 定义，浅色下对比度按 WCAG AA 校验；主题切换持久化到 `localStorage`（`aidaily:theme`）并在首屏前由内联脚本恢复，避免闪烁。每页首位是「跳到主要内容」skip link（`.skip-link`，聚焦显示、目标 `#main-content`）；`prefers-reduced-motion: reduce` 下关闭过渡/动画并把平滑滚动改为 `auto`；按钮、链接、开关与折叠标题均带 `focus-visible` 焦点环；侧栏与右栏使用细滚动条（`.scroll-side`，列表区 `.scroll-thin`），侧栏底部不再有渐隐遮罩（第 5 轮已移除，层次由发丝边框承担）。
- **偏好存储**：主题、隐藏源、已读状态、信息源筛选展开状态仅保存在当前浏览器 `localStorage`（`aidaily:*`），隐私模式下退回内存兜底。

### 设计规范（DESIGN.md）

完整规范见根目录 [DESIGN.md](DESIGN.md)（含 YAML token、排版阶梯、组件规则、自查清单与第 6 轮补充的交互与反馈规范），实现以 `src/styles/global.css` 与 `src/components/**` 为准。

- **来源与改编**：改编自 [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) 的 `linear.app/DESIGN.md`（MIT，142k★ 集合中的一份）。改编点：① 唯一强调色由 Linear 薰衣草紫换为 ai-daily 的翠绿「热度」色（深色 `#3ecf8e` / 浅色 `#157a54`，浅色下 `--heat` 与徽章文字用 `#0f5e40` 保证 AA）；② 补充浅色模式（Linear 原版只有深色）；③ 字号阶梯按资讯面板收敛（`display-xl` 48 → `headline` 24 → `body` 14 等，取消 `Noto Serif SC` 展示衬线，全站单一无衬线声部）；④ 营销大标题改为真实数据界面主角（信息流、日报正文、来源图表）。
- **交互与反馈规范（第 6 轮补充）**：DESIGN.md 新增「交互与反馈规范」一节，来源为 `thesysdev/openui` 的 React 组件行为（Callout / Button / Tabs / Chips / FormControl / ThemeProvider）与 `VoltAgent/awesome-design-md` 多份 DESIGN.md 的通用 UX 规则（空态、禁用原因、触控、动效、焦点），经 2026-12-20 逐页点击审计后收敛为本站规则，涵盖：状态计数反馈（`role="status" aria-live="polite"` 的「显示 N / 共 M 条」+ 一键「清空筛选」）、空态必须给下一步按钮、禁用必须给原因、sticky 只给核心导航（顶栏 56px / 移动端约 105px）、skip link / 首个 heading 为 H1 / 图标链接可访问名 / `aria-busy` / `aria-current`、触控目标 ≥40px（桌面 28–32px）、长页底部镜像上一期/下一期与「回到顶部」、`prefers-reduced-motion` 关闭过渡与平滑滚动、外链 `↗` + `target="_blank" rel="noopener noreferrer"`。
- **深色色板（默认）**：canvas `#010102`；`surface-1..4` `#0f1011` / `#141516` / `#18191a` / `#191a1b`；`hairline` `#23252a` / `hairline-strong` `#34343a` / `hairline-tertiary` `#3e3e44`；ink `#f7f8f8` / `#d0d6e0` / `#8a8f98` / `#62666d`；accent `#3ecf8e` / hover `#5ee0a8` / pressed `#24b47e` / on-accent `#04140d`；语义色 warning `#f5a623`、danger `#ff5c5c`。
- **浅色色板（补充）**：canvas `#ffffff`；`surface-1..4` `#f6f7f8` / `#eef0f2` / `#e6e8eb` / `#dfe2e6`；`hairline` `#e4e6ea` / `#cdd1d6` / `#b6bbc2`；ink `#0a0b0d` / `#2a2d33` / `#5c616a` / `#6f757f`；accent `#157a54` / hover `#126e4b` / pressed `#0f5e40` / on-accent `#ffffff`；warning `#9a4708`、danger `#dc2626`；`--heat` 用 `#0f5e40`（`#157a54` 在 `accent/12` 底上仅 4.23:1，11–12px 热度徽章改用此色过 AA）。
- **层级与形状**：四层表面阶梯 + 1px 发丝边框承担层级；卡片 = `surface-1` + `hairline` + 12px 圆角，按钮/输入框 8px、徽章 4px，胶囊只给状态/筛选/开关；不使用投影卡片、氛围渐变、毛玻璃、多色渐变；列表 = 一个 `surface-1` 面板 + 行间发丝分隔。
- **用色与字体**：翠绿只用于品牌标记、主 CTA、focus 环、链接/悬停强调、热度徽章/热度条与图表主色；标题权重 500/600 + 负字距，正文 400，数字统一 `tabular-nums`（`.num`）；来源身份色（`sourceColor`）降饱和为辅助色；语义色仅用于状态（`warning` 过期/沿用/部分失败，`danger` 失败/错误）。
- **对比度**：深/浅两套共 26 组前景/背景配对全部通过 WCAG AA（正文 4.5:1、大字 3:1）；浅色 `--ink-tertiary` 由初稿 `#8b9099` 调到 `#6f757f`，浅色 `--heat` 用 `#0f5e40` 让 11–12px 热度徽章过 AA。
- **功能与文案**：第 4 轮的交互、功能与命名口径全部保留（刷新三路径、信息源筛选、来源官网外链、TopBoard 分组筛选、虚拟列表等，见下）。

### 界面修复记录（2026-12-20 第 4 轮）

- **分组页宽度修复**：`Layout` 的 `body` 为 `flex min-h-dvh flex-col`，外层页面容器此前缺 `w-full` 导致 Newsletter 等分组页在宽屏下变窄；首页、5 个分组页、日报页外层容器均补 `w-full`，1440 宽度下 5 个分组页 `main` 宽度一致（均 992px），虚拟列表保留（Newsletter 173 条）。
- **按钮/链接自审**：`SourceCredibility` 展开后摘要文字切换为「收起完整说明」；分组卡片「查看全部 N 条」常显；`DailyDigestCard` 要点标题直达原文、来源可点官网、移动端可见「查看完整日报」；日报速览分组条统一可点跳 `/group/{id}/`；`FailedSources` 源名可点官网 + 真实按钮「打开信息源筛选 →」；`UsageTips` 去掉「左侧」表述并提刷新；`FeedList` 无热度组禁用「热度优先」并说明原因、「恢复全部」改文字按钮、补空状态提示；`HeatChart` 标题与来源外链；全站补全多处 `focus-visible`。

### 界面修复记录（2026-12-20 第 5 轮：按 DESIGN.md 重设计）

- **token 重写**：`src/styles/global.css` 由 oklch 换成 DESIGN.md 十六进制色板，新增 `--surface-1..4`、`--hairline` / `--hairline-strong` / `--hairline-tertiary`、`--ink-secondary` / `--ink-tertiary`、`--accent` / `--accent-hover` / `--accent-pressed` / `--on-accent`、`--warning` / `--danger`、`--edge-highlight`，并在 `@theme inline` 暴露为 `bg-surface-1`、`border-hairline`、`text-ink-secondary`、`bg-accent` 等 Tailwind 颜色；`--font-display` 统一指向无衬线栈。
- **清理旧装饰**：移除 `body::before` 径向渐晕、`Noto Serif SC` 展示衬线引用与 `font-display` 粗体标题、`bg-card/60` 类半透明叠层、卡片投影与 `backdrop-blur`（含 Header 与 Tooltip；全站 computed shadow 0 个，仅保留 `.edge-top` 的 1px 内高光 utility）；仅保留 TopBoard/列表热度条的 `from-heat/70 to-heat/10` 单色渐隐（DESIGN.md 明确允许）。
- **组件落地**：`ui/button`（default / secondary / ghost / outline 四变体，primary 用 `accent-hover` / `accent-pressed`，secondary 为 `surface-1` + `hairline`）；`ui/badge`（新增 `ai` 变体 = `surface-2` + `hairline`，secondary 改为状态 pill `surface-2` + Ink Secondary，heat 为 `primary/12` + `text-heat` 4px 圆角）；`ui/switch`（开 = `accent`、关 = `hairline-strong`，滑块 `foreground` / `on-accent`，无投影，`after` 伪元素扩大点击区）；`Layout` / `Header`（56px 顶栏 `h-14`、`canvas` 底 + 底部 hairline，移动端刷新/主题按钮 40×40，移动端导航胶囊当前项 `surface-3` 底、其余 `surface-2` hover）；`Sidebar`（当前分组 `surface-2` + 左缘 2px Accent 竖线）/ `OverviewRail` / `FeedList` / `ItemRow` / `SourcePanel` / `TopBoard`（选中态一律 `surface-2/3`，不再实心主色填充；列表为 `surface-1` 面板 + 发丝分隔；AI / +N 源小标改中性 surface）；`DailyPage` / `DailyEntryRow`（日报正文 15px / 1.8、今日概要与引用块 2px Accent 左边 + `surface-1`、条目行发丝分隔）；`HeatChart`（条形 `var(--accent)`、失败条 `var(--border)`、轴标签 11px Ink Subtle、网格 `hairline`、Tooltip `surface-3` + `hairline-strong` 无阴影）；`data.ts` 的 `GROUPS` 与 `SOURCE_COLORS` 降为低饱和辅助色（未知源哈希改为 `hsl(h 34% 60%)`）。
- **字号阶梯**：首页 `h1` 24px / 600 / -0.5px；日报 `h1` 桌面 32px / 600 / -0.8px（移动端 26px / -0.5px）；卡片标题 15–18px；正文 14 / 15px；眉题 12px / 500 / 0.4px 大写；`.num` 保持 `tabular-nums`。
- **零回归**：第 4 轮的刷新三路径（已是最新 / 新版本 `?r=` 重载 / 失败重试）、信息源筛选（5 组独立折叠 / 恢复全部 / `scopeHint` / 移动端 `<details>`）、全部来源官网外链、TopBoard 分组筛选、虚拟列表（Newsletter 173 条）、`BASE_PATH` 子路径、深 / 浅色切换全部保留。
- **QA**：9 条路由 × 1440 / 390 × 深 / 浅共 36 组全部 200、0 console error、0 失败请求、无横向溢出；5 个分组页 `main` 宽 992px@1440 / 358px@390；外链均 `target="_blank" rel="noopener noreferrer"`、无嵌套 `<a>`、无空 href；`npm run typecheck` 0 / `npm run test` 41/41 / `npm run diagnose:strict` 0 / `npm run build` 0（含 `BASE_PATH=/ai-daily` 子路径构建）。

### 界面修复记录（2026-12-20 第 6 轮：小白视角交互审计与修复）

- **sticky 头部（问题 → 修复）**：原来顶栏与数据过期提示条都包在 sticky `<header>` 内（桌面 106px、390px 移动端 205px），滚动时侧栏/右栏 `sticky top-20` 顶部被遮 26px。现在 sticky 只保留 56px 顶栏（`h-14`）+ 移动端横滑分组导航（≈105px）；`FreshnessNotice` 移到 `<header>` 之外随页面滚走；桌面用顶栏 `lg:border-b`、移动端用分组导航 `border-b`（二选一，无双线），提示条改为 `border-b`。
- **可访问性**：`Layout.astro` 首位新增「跳到主要内容」skip link（`href="#main-content"`，`.skip-link` 平时位移隐藏、键盘聚焦时固定显示在左上角）；三个 `<main>` 加 `id="main-content" tabindex="-1" class="scroll-mt-[100vh] outline-none"`；侧栏「按分组浏览」`<h2>` → `<p>`、`SourcePanel` 包裹展开按钮的 `<h2>` → `<div>`（9 条路由 DOM 首个 heading 均为页面 H1）；Header logo 链接补 `aria-label="AI 日报 · 返回总览"`（390px 下不再是无名链接）；`FeedList` 搜索框加 `aria-label="搜索标题或摘要"`；`RefreshButton` 与 `FreshnessNotice` 的刷新按钮加 `aria-busy`。
- **列表反馈与空态**：`FeedList` 在有搜索 / 「只看未读」/ 隐藏来源时显示 `role="status" aria-live="polite"` 的「显示 N / 共 M 条 · 搜索「x」/ 只看未读 / 已隐藏 K 个来源」，搜索或未读生效时提供「清空筛选」；无结果空态按原因给「清空搜索 / 查看全部条目 / 恢复全部来源」按钮；`Segmented` 分段按钮由 `h-9 sm:h-7` 改为 `h-10 sm:h-8`（移动 40px / 桌面 32px）。
- **日报页**：`DailyPage` 底部新增与顶部同款的「上一期 / 下一期」镜像导航（`aria-label="往期切换与回到顶部"`）与「回到顶部」（`href="#main-content"`），顶部与底部共用 `periodNavLinkClass`。
- **动效**：`src/styles/global.css` 新增 `@media (prefers-reduced-motion: reduce)`（关闭过渡/动画时长，`scroll-behavior` 设为 `auto`）与 `.skip-link` 样式。
- **验证**：`npm run typecheck` 0 / `npm run test` 41/41 / `npm run build` 0（9 页）；9 路由 × 1440 / 390 × 深 / 浅共 36 组全 200，0 console error / pageerror / 失败请求，横向溢出 0，嵌套 `<a>` / 空 href / 外链缺 `_blank` 或 `rel` 均 0，`box-shadow` 0，渐变仅 TopBoard 10 条单色渐隐条；实测 1440 滚动后 header 高 56、侧栏/右栏顶 80，390 滚动后 sticky 高 105 且提示条滚出视口；skip link 首次 Tab 聚焦、Enter 后焦点落 `MAIN#main-content`；搜索 `OpenAI` 显示 22/173、`the` 显示 95/173；日报 12-20 底部上一期跳 12-19、12-19 底部下一期跳 12-20、回到顶部后 `scrollY` 回到 0；reduced-motion 下 `scroll-behavior: auto`。

### 本轮新增记录（2026-12-20 第 7 轮：搜索、SEO 与运维工作流）

- **搜索页 `/search/`**：新增 `src/pages/search.astro`、静态索引端点 `/search-index.json` 与 `src/components/search/*` 搜索岛（`GlobalSearch` + 分组 chips、结果列表、引导、空态、加载/失败状态面板）；Header 顶栏新增搜索图标，侧栏与移动端导航加「搜索」，页脚加「RSS 订阅」；检索逻辑集中在 `src/lib/search.ts`（纯函数，供岛屿与单测复用）。
- **SEO / 订阅 / 404**：`Layout.astro` 输出 canonical、RSS alternate、Open Graph / Twitter、JSON-LD（WebSite + SearchAction、日报 Article），`noindex` 用于 404；新增 `/rss.xml`、`/sitemap.xml`、`/robots.txt` 构建期端点与 `src/lib/{seo,xml,rss,sitemap}.ts`；`DailyPage` 与日报路由使用 `buildDailyDescription` 生成 meta description，`/daily/` canonical 指向最新一期；新增 `public/og-image.png`（1200×630）。
- **运维工作流**：`fetch.yml` 新增 `issues: write`、`timeout-minutes: 15`、`Diagnose data`（`node scripts/diagnose.mjs --summary`）、失败时 `Report failure issue`（`[ops] 定时抓取失败`，已有 open issue 则追加评论）与成功时 `Close failure issue on success`（评论恢复链接并关闭）；`pages.yml` 新增 `workflow_run`（监听 `fetch` 完成且仅 `conclusion == 'success'` 时构建部署，因默认 `GITHUB_TOKEN` push 不触发 `push` 事件）、`timeout-minutes`、构建前数据新鲜度检查（`generatedAt` 超过 12h 只告警）、构建导出 `generatedAt`、部署后冒烟检查（`?smoke=<run_id>` 绕 CDN 缓存；校验首页 HTTP 200 与 `canonical`、`/meta.json` 的 `generatedAt` 与本次构建导出的值一致，另可选探测 `sitemap.xml` / `rss.xml`；`continue-on-error` 只告警不影响部署结论）。
- **测试**：新增 5 个测试文件（`search` / `seo` / `feed-output` / `diagnose-summary` / `daily-description`），测试文件总数 10、用例 78 项；`scripts/diagnose.mjs` 导出 `buildMarkdownSummary` 并保留 `resolve(process.argv[1]) === fileURLToPath(import.meta.url)` 主模块守卫（import 不触发主流程）。

## 部署到 GitHub Pages

1. 在 GitHub 新建仓库并推送 `main` 分支。
2. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. 之后 `push` 到 `main`、Actions 页手动 `workflow_dispatch`，或 `fetch` workflow 成功完成（`workflow_run`，仅 `conclusion == 'success'`）都会触发 `.github/workflows/pages.yml`：
   - `build` job（`timeout-minutes: 15`）：`npm ci` → 数据新鲜度检查（按 `data/latest.json` 的 `generatedAt`，超过 12 小时输出 `::warning::`，不失败）→ `npm run build`（`BASE_PATH=/${{ github.event.repository.name }}`、`SITE_URL=https://${{ github.repository_owner }}.github.io`）→ 导出本次构建的 `generatedAt` → `configure-pages` → 上传 `dist/` 作为 Pages artifact；
   - `deploy` job（`timeout-minutes: 10`）：部署到 `github-pages` 环境；部署成功后做冒烟检查（`continue-on-error`，仅告警不影响部署结论）：带 `?smoke=<run_id>` 绕开 Pages CDN 缓存拉取首页与 `/meta.json`，断言首页 HTTP 200 且含 `<link rel="canonical"`、`meta.json.generatedAt` 与本次构建导出的值一致，并可选探测 `sitemap.xml` / `rss.xml`（未就绪只告警）。
   - 说明：`fetch` workflow 使用默认 `GITHUB_TOKEN` 推送时 **不会触发 `push` 事件**，因此 `pages.yml` 通过 `workflow_run` 在 `fetch` 成功后触发部署；该改动推送到 `main` 后才生效。
4. 定时抓取由 `.github/workflows/fetch.yml` 负责（每 2 小时 `0 */2 * * *` + 手动 `workflow_dispatch`，`timeout-minutes: 15`，`concurrency` 组 `fetch-data` 串行、不取消进行中的任务；`permissions` 含 `contents: write` 与 `issues: write`）：`npm ci` → `npm run fetch` → `npm run daily`（`continue-on-error`，失败不阻断）→ `Diagnose data`（`node scripts/diagnose.mjs --summary`，摘要追加到 job summary）→ 门禁 `npm run typecheck` / `npm run test` / `npm run build`（用本轮新数据）→ 有变更才 `git pull --rebase --autostash` 后提交 `data/` 与 `docs/daily/` 并 push。采集步骤或门禁失败则不提交；`failure()` 时由 `Report failure issue` 创建或评论 `[ops] 定时抓取失败` issue（已有 open 则追加评论，不重复建），`success()` 时由 `Close failure issue on success` 评论本次恢复链接并关闭该 issue（两个步骤均 `continue-on-error`，不影响原始成功/失败状态）。

### 本地验证子路径构建（PowerShell）

```powershell
$env:BASE_PATH = '/ai-daily'
$env:SITE_URL = 'https://example-user.github.io'
npm run build
npm run preview     # 检查资源路径是否带 /ai-daily/ 前缀
```

（bash 下等价写法为 `BASE_PATH=/ai-daily SITE_URL=https://example-user.github.io npm run build`。）

### 用户站 / 自定义域名

- **用户站**（仓库名为 `<owner>.github.io`）：把 `pages.yml`（以及 `fetch.yml` 门禁构建步骤）里的 `BASE_PATH` 改成 `/`，`SITE_URL` 设为 `https://<owner>.github.io`。
- **自定义域名**：在 Pages 设置里配置 Custom domain，并把 workflow 的 `SITE_URL` 改为 `https://你的域名`、`BASE_PATH` 改为 `/`。

## 测试与验收

```powershell
npm run typecheck    # tsc --noEmit
npm run test         # node:test 单元测试（tests/*.test.ts，15 个文件共 158 项）
npm run build        # Astro 构建（验证数据契约与前端兼容）
npm run diagnose     # 数据健康诊断（默认始终退出 0，打印 WARN）
node scripts/diagnose.mjs --summary   # 额外输出 Markdown 健康摘要（有 GITHUB_STEP_SUMMARY 时追加写入）
npm run diagnose:strict   # 有 WARN 时退出码 1
```

- 当前 15 个测试文件共 **158 项**（2026-12-26 口径；第 7 轮新增 5 个文件 37 项，第 9 轮 `markdown.test.ts` 新增 7 项 `clampOverviewAtSentenceBoundary` 用例并新增 `daily-overview.test.ts` 19 项，第 10 轮新增 `weekly-board.test.ts` 16 项，第 11 轮产品/文案调整未新增测试文件，第 15 轮信息聚焦新增 `focus.test.ts` 23 项，第 16 轮按审查修订：`src/lib/focus.ts` 拆为桶文件 + `focus-*` 子模块，旧 `focus.test.ts` 拆入 `focus-clustering.test.ts` 18 项 / `focus-board.test.ts` 16 项 / `focus-archives.test.ts` 4 项，并按 A1–A8 新规则重写/补齐断言）：
  - `date.test.ts`（4 项）：Asia/Shanghai 跨日界与时间格式化；
  - `heat.test.ts`（7 项）：源内名次分、并列按时间、无 `heat` 为 `null` 不占名次、分源排名、跨源排序，以及 **`heatMode: cumulative` 源 `heatScore=null` 仍保留 `heat/heatLabel`**、**累计源条目在跨源排序中按发布时间参与**；
  - `markdown.test.ts`（15 项）：Markdown 转义、含括号 URL 包裹、非 http(s) 链接只输出纯文本、`toSafeHttpUrl`、`truncateChars`、**`truncateAtBoundary` 标点边界截断（约 150 字）**、**截断后转义仍不超长且不产出脚本**、摘要清洗；以及 **`clampOverviewAtSentenceBoundary` 今日概要裁剪**（未超长原样返回、首尾空白与换行/多空格清洗、空串/纯空白、超长裁到最后一个句末标点且无 `…`、无句末标点时逗号收束补「。」、无任何标点保留整段、句末标点后的右引号保留且不中途截断）；
  - `sources.test.ts`（10 项）：alphaXiv URL 解析、Techmeme 外链提取（自站/子域/伪装后缀）、AI 关键词词边界、源内过滤（`maxAgeDays`、`skipUndated` 与关键词组合），以及 **`site` 必填与 http(s) 校验**（缺 `site` / 非法 `site` 报错、合法 `site` 通过、真实 `sources.yaml` 通过且 64 个源均有合法 `site`）；
  - `url.test.ts`（12 项）：URL 规范化与 arXiv 去版本、item id、非法 URL 丢弃、跨源去重（heat 优先/高者胜/时间新者胜/三方合并）、**累计源与正常源同 URL 时正常源为主来源且拿名次分**、**累计源对累计源按 heat 高者胜且最终 `heatScore=null`**、归属贡献计数；
  - `search.test.ts`（12 项，第 7 轮新增）：`tokenizeQuery` 小写/去重/空串；ASCII 整词边界（`ai` 不命中 `OpenAI`、`openai` 命中 `OpenAI-compatible` 但不命中 `openaicom`）；CJK 子串；多词 AND；大小写与多余空白；`relevanceScore` 3/2/1 权重与累加；`searchEntries` 排序（标题 > 摘要 > 来源，同分按 `compareByRank`）；分组筛选；空查询默认排序返回全部且不修改入参；`compareByRank` 降序链；`buildSearchIndex`（摘要截断 200、省略空字段、来源 label 回填、`heatMode: cumulative` 保留、`matchedSources` 保留）；`SEARCH_GROUP_CHIPS` 与 `isSearchGroupFilter`；
  - `seo.test.ts`（11 项，第 7 轮新增）：`buildCanonical` 子路径拼接与去重、无 origin / 非法 origin / `localhost` 返回 null；`normalizeOrigin`；`normalizeBasePath`；`stripBasePath` 幂等；`buildOpenGraph` 无/有 url、image 的 `twitter:card` 与 `og:image` 尺寸；`serializeJsonLd` 转义 `<` / `>` / `&` / `\u2028` / `\u2029` 且 `JSON.parse` 可还原、标题含 `</script><script>alert(1)</script>` 不出现原始 `</script>`；`buildWebsiteJsonLd` 有/无 `searchUrl`；`buildArticleJsonLd` 的 `isPartOf` / `publisher`；`clampText` 按码点截断不切坏 emoji；
  - `feed-output.test.ts`（7 项，第 7 轮新增）：`escapeXml` 五实体；`xmlDate` 东八区日期与非法值 null；`rssPubDate` 东八区零点和 RFC 822；`rssPubDate` 非法回退 fallback / Unix 纪元；`buildRssXml`（XML 声明、`atom:link`、条目转义、`guid isPermaLink="true"`）；`buildRssXml` 省略可选字段与空条目；`buildSitemapXml`（urlset 命名空间、有/无 lastmod、转义、空列表）；
  - `diagnose-summary.test.ts`（4 项，第 7 轮新增）：`buildMarkdownSummary` 标题/总览计数/源状态表/分组表；表格 `|` 与换行转义、超长 error 截断 120 字；warnings 为空显示「无告警」、非空逐条输出并压平换行；缺失 `generatedAt` / 每日 MD / 0 条目不出现 `NaN`（同时验证 import 不触发主流程）；
  - `daily-description.test.ts`（3 项，第 7 轮新增）：`buildDailyDescription` 无文档默认描述；今日概要优先（解码实体、压空白、截到 150 字）；无概要时回退条目统计 → 统计行 → 默认描述；
  - `daily-overview.test.ts`（19 项，第 9 轮新增）：`sanitizeOverviewText`（空白压缩、已有句末标点保留、结尾 `…`/`...` 退到最近完整分句并补句号、仅省略号返回空串）；`resolveDailyOverview`（`overview` 优先并清洗、缺失/空白/仅省略号回退 `generated`、`unknown`/`null` 文档/无数据返回 `null`）；`generateDailyOverview`（仅规模、仅分组、完整文档的规模/分布/要点句及「」标注、无来源名、只用已有字段、无省略号且每句以「。」结尾）；`buildDailyGroupBreakdown`（count>0 过滤、条数降序与同数稳定、`sharePercent` 四舍五入、`totalCount` 优先、`href`/label/accent 回退）；`DAILY_OVERVIEW_GENERATED_NOTE` 非空；
  - `weekly-board.test.ts`（16 项，第 10 轮新增）：`selectWeeklyArchiveDates`（闭区间 7 天含 anchor-6 排 anchor-7、升序去重、跳过非法与不存在的日期、自定义 `windowDays`）；`compareWeeklyEntries`（计分优先、`totalScore`/`daysOn`/`bestScore`/`publishedAt` 降序与 `id` 升序、`null` 时间与分数最后、未计分仅按发布时间与 id）；`buildWeeklyBoard`（空归档、窗口筛选与 `anchorDate`/`days`、同 URL 跨天合并（`daysOn` 按日期去重、`null` 不计分、`totalScore`/`scoredDays`/`bestScore`）、代表字段取最后一次出现且周榜 `heatScore` 恒为 `null`、空白 URL 跳过、重复日期以后出现者为准、未计分条目的排序与保留、单源 cap 12 后再全局排序、`options` 覆盖 `windowDays`/`perSourceCap`）；`loadWeeklyBoard`（临时目录中只读合法归档并跳过坏 JSON / 非法文件名 / 非法日期 / 非数组 `items`、目录不存在或为空返回空周榜）；
  - `focus-clustering.test.ts`（18 项，第 15 轮新增、第 16 轮补测）：`normalizeFocusUrl`（host 小写、去 www/跟踪参数/末尾斜杠/hash、YouTube 归一为 video id、arXiv 去版本号）与 `scripts/lib/url.ts` `normalizeUrl` 的 parity；`tokenizeTitle`（去 URL、ASCII 词 ≥3 去停用词、纯数字不算 ASCII、CJK bigram、数字单独收集）；`titleSimilarity`（三路取最大、版本/数字冲突守卫 5.6 vs 5.7 / 2025 vs 2026 / 5 个 vs 6 个、短标题、0.6 边界）；`sourceOrgId`（official 按厂商归一，其余回退 `sourceId`）；`selectFocusArchiveDates`（闭区间、升序去重）；同 URL 跨源合并与 `matchedSources` 计入来源/机构、leader 取最高 `heatScore`、`related` 按 org 聚合；Jaccard 0.6 合并 / 0.4 不合并与阈值覆盖；同源同事件与同厂商官网 + YouTube 合并；中英混排、纯 CJK、版本冲突、短标题、URL 单元非 leader 标题命中、github 不合并；跨机构合并 leader 优先非 YouTube；并查集传递闭包；数字冲突 2025 vs 2026、5 个 vs 6 个不合并；> 3 天时间邻近不合并；高频 token（> 200 篇 unit 共享）仍参与合并；同输入两次构建 `deepEqual`（确定性）；
  - `focus-board.test.ts`（16 项，第 15 轮新增、第 16 轮补测）：五类分值精确构造（github 无时间 60 分仅 `top-of-source`、共现 68、持续分只按 `scoredDays`、首发 30、月榜 30、72h 衰减 34）；A2 daily 过滤 `official` / `newsletter` / `cn` 的未来时间戳与 48h 上界（`github` / `ai-news` / `papers` 保留，未来时间戳的 github 时效 0）；A2 时效边界（24h 10 分、超 24h 7 分、超 48h 4 分、超时 0 分、未来 0 分、无时间 0 分、月榜恒 0）与 `fresh` 条件；A1 `generatedAt` 锚点与缺失/非法回退东八区日界（含 daily 48h 边界与仅锚点归档生效）；A4 首发分按簇内分组判定（leader 非官方也可得、全 official 不得）；A5 `related` 按 org 聚合（同厂商多 unit 取最优）、仅同链接 `null` 占位与 `sourceId` 稳定选取、排序（有标题在前）与截断 8 条但 `relatedTotal` 不截断；weekly 7 天 / monthly 30 天窗口与 anchor 选择、非法 anchor 或窗口内无归档返回空榜；空归档与常量口径；A6 无每组保底、`MIN_FOCUS_SCORE = 30` 边界（30 入选 / 29.4 排除）、达标不足不补、`boardSize: 0`；A6 Pass 2 每组 ≤3；同 `sourceId` 上限 2（Pass 3b 才放宽）；Pass 3a 放宽组上限（仍守同源 ≤2）后再 Pass 3b；最终排序（`focusScore` → `publishedAt` null 最后 → `id`）；A8 非法条目（`sourceId` / `title` / `url` / `group`）被过滤；
  - `focus-archives.test.ts`（4 项，第 15 轮新增、第 16 轮补测）：`loadFocusBoards` 只读合法归档并跳过坏 JSON / 非法文件名 / 非法日期 / 非数组 `items`（新分值口径 load-1 70 / load-2 30）；透传顶层 `generatedAt` 作为日界锚点（晚于锚点的 official 不入选）、缺失或非法（非 ISO）回退东八区日界、带时区偏移的 ISO 同样透传；`readArchiveFiles` 按文件名升序读取、跳过非法文件与非对象条目、`generatedAt` 仅接受可解析 ISO 字符串、目录不存在返回空数组；目录不存在或为空时返回三个空榜。
- `fetch.yml` 在提交前依次跑 `typecheck` / `test` / `build`（用本轮新数据），任一失败则不提交，保证仓库数据与前端始终可构建。
- `diagnose` 输出：总条目、源数量与状态（ok / stale / fail）、源 `itemCount` 合计（归属贡献数，可大于条目数）、无 URL 与非 http(s) URL 计数、`heat` 为 null 计数、数据日期对应的每日 MD 是否存在、逐源明细（`itemCount` / `contributed` / `primary` / `withHeat` / `withHeatScore` 等）、group stats、各 host 分布 top 15、源域名直链统计（RSS 发布方链向自家域名属正常，只有聚合站 Techmeme/AIHOT/Trendshift 自链才报 WARN）、摘要来源与跨源合并条目统计；加 `--summary` 额外输出「## ai-daily 数据健康摘要」Markdown（源状态表 / 分组表 / 告警；表格单元格转义 `|` 与换行，error 截断 120 字），写入 `GITHUB_STEP_SUMMARY` 或 stdout。

## 已知限制

- **第三方镜像/非官方端点可能失效**：机器之心走知乎第三方镜像 `rss.lilydjwg.me`，Cool Papers（`papers.cool`）与 arXiv Atom API 均依赖第三方服务，可能随时变更或限流；失败时该源会标 `stale` / `fail`，不影响其他源。
- **HTML 解析需维护**：GitHub Trending、Trendshift、HotRepo、AIBase、AI工具集等页面结构由上游决定，改版后需同步更新 `scripts/lib/sources.ts` 中的解析器。
- **JSON API 非正式契约**：Hacker News（Algolia）、HelloGitHub、HF Daily Papers、alphaXiv、AIHOT 等接口字段变化时需更新对应 adapter。
- **公共 RSSHub 403**：`rsshub.app` 对 Actions IP 常返回 403，依赖 RSSHub 的源需自建实例并配置 `RSSHUB_BASE_URL`。
- **原始热度不可跨源比较**：只用于 `heatScore` 源内排名与 `heatLabel` 展示；累计型指标（`heatMode: cumulative`，如 HelloGitHub 累计点击、Semantic Scholar 被引）只展示原始文案，不参与 `heatScore`、跨源榜与每日要点排序。
- **本地偏好不跨设备**：主题、隐藏源、已读状态、信息源筛选展开状态仅存于当前浏览器 `localStorage`；隐藏源与已读只立即过滤「全站热门」榜与分组页列表，聚焦榜、静态卡片与日报不受影响。
- **静态快照不随信息源筛选变化**：聚焦榜、分组卡片、首页日报卡与日报页在构建期生成，不会因本地隐藏源或已读状态而改变；日报页条目时间/来源回填依赖构建期的 `data/latest.json`。
- **数据新鲜度取决于定时任务**：仓库 Actions 的 schedule 可能有延迟；需要立即更新时手动触发 `fetch` workflow。静态站抓取时间写死在构建产物里，浏览器侧超过 6 小时会看到「数据可能过期」提示（`FreshnessNotice`，提供「立即刷新」），右上角「刷新」按钮可随时检查是否有新版本（有则带 `?r=时间戳` 重载当前页），但真正重新抓取仍只能靠 Actions / 本地脚本。数据每 2 小时抓取并重算当天日报（当天归档 `data/YYYY-MM-DD.json` 与 `docs/daily/<date>.md` 被当日最新快照覆盖），历史日期以归档为准；站点文案只承诺「每 2 小时更新」，不承诺「每天 0 点发布」。
- **RSS 每期 `pubDate` 取当日 00:00**：`rssPubDate` 按东八区当天 00:00 换算为 RFC 822（有单测锁定语义，本轮不改），不是实际抓取或发布时间；且当天日报会被当日最新快照覆盖，日期对应内容以归档为准。
- **AI 概要与逐条摘要取决于仓库 Secrets**：仓库未配置 `ENABLE_AI_SUMMARY` / `LLM_*` 时，CI 生成的日报不含 `## 今日概要` 与逐条 AI 摘要（`data/latest.json` 中 `summarySource === "ai"` 为 0 条），站点回退为按分组与要点确定性整理的摘要；本机 `.env` 配好后手动 `npm run daily` 才会生成 AI 内容并回写 `data/`（`.env` 不入库，CI 不读取）。
- **未启用的源**：`sources.yaml` 中 `enabled: false` 的 6 个源（`newsminimalist`、`semantic-scholar`、`the-batch`、`x-openai`、`weibo-moonshot`、`bili-moonshot`）未接入抓取，开启前需确认端点/密钥/自建 RSSHub 可用（见上文清单与 `sources.yaml` 注释）。
- **搜索索引随构建期数据静态生成**：`/search-index.json` 只包含构建时 `data/latest.json` 的精简字段（标题 / 摘要 / 来源名等，摘要截到 200 字），不是全文检索，也不做关键词高亮；索引在 `/search/` 挂载后拉取，搜索页在禁用 JavaScript 时只能看 `<noscript>` 兜底的前 10 条热门与导航链接。
- **SEO 依赖 `SITE_URL`**：本地默认构建不配置 `SITE_URL` 时，`canonical` / `og:url` / `og:image` / JSON-LD 整体跳过（避免输出 localhost），`/rss.xml` 与 `/sitemap.xml` 退回站内相对路径；线上绝对地址与 `robots.txt` 的 `Sitemap:` 行由 `pages.yml` 注入的 `SITE_URL` 决定。
- **robots.txt / sitemap.xml 需手动提交搜索引擎**：站点只输出这两个文件，未接入 Google Search Console / Bing Webmaster Tools 的自动提交；需要在对应后台手动提交 `sitemap.xml` 才会被收录。
- **工作流改动需推送到 `main` 后生效**：`pages.yml` 的 `workflow_run` 触发、部署后冒烟检查、`fetch.yml` 的告警 issue 与 `--summary` 步骤只在远端 `main` 上的新版本工作流运行时生效；本地无法验证 GitHub Actions 的实际触发与 issue 写入行为。
- **部署后冒烟检查只告警**：`pages.yml` 的冒烟检查设置了 `continue-on-error: true`，失败会输出 `::warning::` 并把该步骤标黄，但不会改变部署结论；若发现告警需查看运行日志排查 CDN 缓存或产物问题。

## License

见 [LICENSE](LICENSE)。
