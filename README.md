# ai-daily

每日 AI 资讯聚合站：定时抓取 GitHub 热榜、AI 新闻、论文、Newsletter 与中文源，归一化为统一 JSON 契约，生成人可读的每日 Markdown 日报，并以 Astro 静态站发布到 GitHub Pages。

- 数据契约（两端共同遵守）：[docs/contract.md](docs/contract.md)
- 信息源与每日摘要配置：[sources.yaml](sources.yaml)
- 环境变量示例：[.env.example](.env.example)

## 特性

- **多源聚合**：RSS / Atom、RSSHub 路由、JSON API、HTML 页面四类源，失败隔离（单源失败不影响其他源），失败源可沿用上一轮数据（`stale`）
- **数据契约 v2**：URL 规范化 + 跨源去重（`matchedSources`）、源内名次分 `heatScore`（0-100）跨源统一排序、源状态可观测（`ok` / `stale` / `error`）
- **源内过滤**：时间窗口（`maxAgeDays`）、关键词白名单 / 黑名单（`includeKeywords` / `excludeKeywords`）、丢弃无日期条目（`skipUndated`），支持预设复用
- **可见性**：源失败/陈旧状态、条目来源、原始热度文案（`heatLabel`）与 AI 摘要来源（`feed` / `ai`）都可区分
- **可选 AI 摘要**：OpenAI 兼容端点，只为空摘要条目补一句中文摘要、生成"今日概要"，带 `data/ai-cache.json` 缓存、防编造约束与失败降级
- **每日 Markdown 日报**：`docs/daily/YYYY-MM-DD.md`，由站点内置展示
- **纯静态**：无数据库、无服务端；构建时读取 `data/latest.json`，支持子路径部署（GitHub Pages 项目站）
- **自动化**：GitHub Actions 每 2 小时抓取、校验、提交数据；push 到 `main` 自动构建部署 Pages

## 技术栈

- **前端**：Astro 5 + React 19 岛屿 + Tailwind CSS 4 + Recharts + Radix UI，静态导出
- **数据脚本**：TypeScript（`tsx` 直接运行），`rss-parser`、`yaml`，零数据库
- **测试**：`node:test` + `tsx --test`，TypeScript 类型检查 `tsc --noEmit`
- **CI/CD**：GitHub Actions（`fetch.yml` / `pages.yml`）+ GitHub Pages
- **运行时**：Node.js >= 20

## 目录结构

```
ai-daily/
├─ .github/workflows/
│  ├─ fetch.yml           # 每 2 小时抓取 → 日报 → 门禁（typecheck/test/build）→ 提交 data/ 与 docs/daily/
│  └─ pages.yml           # push main 后构建并部署到 GitHub Pages
├─ scripts/
│  ├─ fetch-all.ts        # 抓取编排：并发抓取 → 源内过滤 → 规范化/去重 → per-source cap → heatScore → 失败回填 → 写 data/
│  ├─ generate-daily.ts   # 读 latest.json → 可选 AI 摘要（逐条 + 今日概要，回写数据）→ 生成每日 Markdown
│  ├─ diagnose.mjs        # 数据健康诊断（源状态、归属贡献、URL 合法性、热度覆盖、host 分布、源域名直链、每日 MD）
│  └─ lib/
│     ├─ config.ts        # sources.yaml 加载/校验、filterPreset 合并、fieldMap
│     ├─ sources.ts       # rss / rsshub / json / html 各源 adapter 与解析器
│     ├─ http.ts          # 带 UA/超时/重试的 fetch
│     ├─ filter.ts        # 源内过滤（maxAgeDays / includeKeywords / excludeKeywords / skipUndated）
│     ├─ url.ts           # URL 规范化、isHttpUrl、item id（sha1 前 8 位）
│     ├─ dedupe.ts        # 跨源去重合并、per-source cap、归属贡献计数
│     ├─ heat.ts          # heatScore 源内名次分与跨源排序
│     ├─ date.ts          # Asia/Shanghai 日期/时间格式化
│     ├─ text.ts          # Markdown 转义、标题链接、文本清洗/截断
│     ├─ env.ts           # 最小 .env 加载器、ENABLE_AI_SUMMARY 开关解析
│     ├─ ai-cache.ts      # data/ai-cache.json 读写
│     ├─ ai-summary.ts    # OpenAI 兼容端点：逐条摘要 + 今日概要（含防编造 Prompt 与解析校验）
│     └─ types.ts         # 契约与配置类型
├─ src/                   # Astro 页面与 React 组件（构建时 import data/latest.json）
├─ data/                  # 自动生成：latest.json、YYYY-MM-DD.json 当日归档（启用 AI 摘要时另有 ai-cache.json）
├─ docs/
│  ├─ contract.md         # 数据契约 v2
│  └─ daily/              # 自动生成：每日 Markdown 日报 YYYY-MM-DD.md
├─ tests/
│  ├─ date.test.ts        # Asia/Shanghai 日期/时间
│  ├─ heat.test.ts        # heatScore 名次分与排序
│  ├─ markdown.test.ts    # Markdown 转义与标题链接
│  ├─ sources.test.ts     # 源解析辅助（外链提取、arXiv 链接重写等）
│  └─ url.test.ts         # URL 规范化与去重键
├─ sources.yaml           # 信息源、过滤预设与每日摘要配置
├─ .env.example           # 本地环境变量示例
├─ astro.config.mjs       # Astro 配置（BASE_PATH / SITE_URL 由环境变量注入）
└─ package.json
```

## 快速开始（PowerShell）

```powershell
npm install          # 安装依赖（或 npm ci）
npm run dev          # 本地预览站点（http://localhost:4321）
npm run fetch        # 抓取所有启用源 → data/latest.json + data/YYYY-MM-DD.json
npm run daily        # 读 latest.json → 生成 docs/daily/YYYY-MM-DD.md（可选 AI 摘要）
npm run build        # 构建静态站点到 dist/
npm run typecheck    # TypeScript 类型检查
npm run test         # 运行单元测试
npm run diagnose     # 诊断 data/latest.json（源状态、归属贡献、URL 合法性、host 分布等）
```

无需数据库、无需服务端：站点是纯静态产物（`dist/`），`data/` 与 `docs/daily/` 都是仓库内的普通文件，由抓取脚本生成并提交。

`npm run diagnose` 默认退出码为 0（问题以 `WARN:` 打印，仅有 WARN 不影响退出码）；需要 CI 门禁时可用 `npm run diagnose:strict`（等价 `node scripts/diagnose.mjs --strict`；Windows 下 `npm run diagnose -- --strict` 在部分 npm 版本会被当成 npm 自身参数而报错），存在告警时退出码为 1。`data/latest.json` 缺失或 JSON 解析失败时始终退出 1。注意「每日 MD 是否存在」按 **数据抓取时间对应的 Asia/Shanghai 日期**（`latest.json` 的 `generatedAt`）判断：若 `data` 更新后还没跑 `npm run daily`，会报一条对应日期 MD 缺失的 WARN。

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
3. 源内过滤（`filterPreset` + `filter`，源级同名键覆盖预设）→ URL 规范化并丢弃非法 URL → 跨源去重合并 → per-source cap（如 `papers-cool` 保留最新 30 条）→ 按源计算 `heatScore`。
4. 全源失败：**不写入** `data/latest.json` / 归档（保持上一轮文件不变）并以非零退出码结束；CI 中该步骤失败后不会提交坏数据。
5. 部分源失败：沿用上一轮 `data/latest.json` 中该源、且 URL 未被本轮其他条目占用的条目，状态标为 `ok:false, stale:true, error`；没有可沿用条目则只标 `ok:false, error`。
6. 写 `data/latest.json` 与当天归档（覆盖写，日期按 Asia/Shanghai）。

**URL 规范化与跨源去重**

- 规范化规则（`scripts/lib/url.ts`）：去 `utm_*` / `ref` / `ref_src` / `fbclid` / `gclid` / `mc_cid` / `mc_eid` 跟踪参数、host 小写、去末尾斜杠（根路径除外）、arXiv `abs` 链接去 `vN` 并统一为 `https`。非法或非 http(s) URL 在准备阶段丢弃。
- 同规范化 URL 跨源合并为一条：有 `heat` 的优先，都有 `heat` 取更高者，否则 `publishedAt` 较新者；被合并掉的来源写入 `matchedSources`。
- item id = `{sourceId}-{sha1(规范化 url) 前 8 位}`。

**itemCount 口径（归属贡献数）**

- `sources[].itemCount` = 该源在最终 `items[]` 中的**归属贡献数**：主来源 `sourceId` 命中的条目计 1，其余条目 `matchedSources` 命中该源再计 1。合并条目对双方都计入，因此 `sum(itemCount)` 可以大于 `items.length`（当前数据中 arXiv 的 30 条全部与 Cool Papers 合并：主来源 0 条，但归属贡献 30 条）。
- `sources[].fetchedCount` = 本轮抓到的原始条目数（过滤/去重前；0 表示抓取失败或 0 条）。
- 页面展示/图表统一用 `itemCount`；详见 [docs/contract.md](docs/contract.md)。

**heatScore（源内名次分）**

- 同源内按 `heat` 降序排名（`heat` 相同按 `publishedAt` 降序，再按 `id` 升序保证确定性），`heatScore = max(0, 100 - (r - 1) * 10)`：第 1 名 100、第 2 名 90 … 第 10 名 10、第 11 名起 0。
- 无 `heat` 的条目 `heatScore = null`（没有热度的源全部为 `null`），前端不以 0 代替；无 `heat` 的条目不占名次。
- 跨源排序统一只用 `heatScore` 降序 → `publishedAt` 降序 → `id`；无 `heatScore` 的排在带分数条目之后、按 `publishedAt` 降序。各源第 1 名同为 100 分，避免单源霸榜。
- 原始热度（star 增量 / points / upvotes / 引用数等）各源量纲不可比，仅通过 `heatLabel` 展示，不参与跨源比较。
- `heatScore` 在去重与 per-source cap 之后计算；字段定义、归档规则与每日 MD 格式见 [docs/contract.md](docs/contract.md)。

## 信息源管理

### 增 / 删 / 隐藏源

- **增删或下线抓取**：只改 `sources.yaml`。`enabled: false` 的源抓取时跳过、也不会出现在站点数据里；删除条目则完全移除。
- **仅隐藏（不重新抓取）**：站点侧栏的"信息源"面板（`SourcePanel`）可对单个源开关显隐，偏好保存在当前浏览器的 `localStorage`（`aidaily:*` 键），只影响本机，不跨设备、不影响抓取与他人。
- 新增源前建议先本地 `npm run fetch` 验证端点与解析结果；`sources.yaml` 加载时会做结构校验，配置写错会直接非零退出并列出问题。

### 新增 RSS / Atom / RSSHub 源（零代码）

```yaml
- id: my-source            # 唯一 ID（出现在 item.sourceId 与 item.id 前缀）
  label: 我的源            # 展示名（页面与日报中显示）
  group: ai-news           # github | ai-news | papers | newsletter | cn
  type: rss                # rss | rsshub | json | html
  url: https://example.com/feed.xml
  enabled: true
  filterPreset: newsletter-recent   # 可选：引用顶部 filterPresets 预设
  filter:                           # 可选：源级覆盖
    maxAgeDays: 14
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

### 当前过滤预设与源（以 `sources.yaml` 为准）

`sources.yaml` 顶部定义四个过滤预设：

| 预设 | 规则 | 用于 |
|---|---|---|
| `ai-news-keywords` | `maxAgeDays: 14` + AI 关键词白名单（AI/LLM/GPT/OpenAI/Anthropic/Claude/模型/大模型/智能体/芯片/agent/transformer 等） | `hacker-news`、`techmeme`（综合科技源只留 AI 相关） |
| `newsletter-recent` | `maxAgeDays: 21` | `tldr-ai`、`rundown-ai`、`bens-bites`（以及未启用的 `the-batch`） |
| `papers-recent` | `maxAgeDays: 14` | `hf-papers`、`alphaxiv`、`papers-cool`、`arxiv`（以及未启用的 `semantic-scholar`） |
| `cn-recent` | `maxAgeDays: 7`（不加关键词白名单，避免漏中文 AI 新闻） | `jiqizhixin`、`qbitai`、`aibase`、`ai-bot`；`aiguanchao` 复用其 7 天窗口并叠加中文 AI 白名单 |

其他源级 `filter` 覆盖：

- `aiguanchao`：在 `cn-recent` 基础上加中文 AI 关键词白名单（AI/人工智能/大模型/智能体/OpenAI/Claude/Gemini/DeepSeek/Qwen/豆包/多模态/算力/芯片/英伟达/具身智能/推理/训练/论文等）与 `excludeKeywords`（`CVE`、`RCE`、`IIS`、`习近平`、`张国清`），用于剔除综合 feed 里的纯漏洞公告/政务人事噪声（当前一轮数据：抓取 50 条 → 过滤后保留 15 条 AI 相关；刻意不排除"漏洞/补丁"以免误杀 AI 安全新闻）。
- `hellogithub`：`maxAgeDays: 60`（`updated_at` 是仓库更新时间，可能几周前，避免把榜单条目误丢）。
- `aihot`、`marktechpost`：`maxAgeDays: 14`。
- 榜单类源（`github-trending`、`trendshift`、`hotrepo`）没有发布时间，不做 `maxAgeDays` 过滤。

### 当前源状态（以 `sources.yaml` 为准）

当前 **启用 20 个**：

| 分组 | 来源（id / 类型 / 备注） |
|---|---|
| github（4） | GitHub Trending（`github-trending`, html）、Trendshift（`trendshift`, html）、HelloGitHub（`hellogithub`, json）、HotRepo（`hotrepo`, html，Nuxt SSR 内嵌榜单，热度=当日新增 star） |
| ai-news（5） | Hacker News（`hacker-news`, json）、Techmeme（`techmeme`, rss，从描述提取原文外链）、AIHOT（`aihot`, json）、AI观潮（`aiguanchao`, rss，中文 AI 白名单过滤）、MarkTechPost（`marktechpost`, rss） |
| papers（4） | HF Daily Papers（`hf-papers`, json）、alphaXiv（`alphaxiv`, json）、Cool Papers（`papers-cool`, rss，链接重写到 arXiv，单源上限 30 条）、arXiv cs.AI（`arxiv`, rss/Atom API，`export.arxiv.org/api/query` 30 条，无热度） |
| newsletter（3） | TLDR AI（`tldr-ai`, rss）、The Rundown AI（`rundown-ai`, rss）、Ben's Bites（`bens-bites`, rss） |
| cn（4） | 机器之心（`jiqizhixin`, rss，第三方知乎专栏镜像）、量子位（`qbitai`, rss）、AIBase（`aibase`, html）、AI工具集（`ai-bot`, html） |

当前 **未启用 3 个**（`enabled: false`）：

| id | 分组 / 类型 | 未启用原因与开启条件 |
|---|---|---|
| `newsminimalist` | ai-news / rss | `/rss` 与 `/rss.xml` 均 404；首页与 `/feed` 被 Vercel Security Checkpoint 429 拦截，暂无可验证的公开端点；找到可用端点并实测后再开启 |
| `semantic-scholar` | papers / json | 无 `S2_API_KEY` 时 `/paper/search` 与 `/paper/search/bulk` 均 429 Too Many Requests；adapter（`genericJsonAdapter`）与 `fieldMap` 已就绪（`citationCount → heat`、`heatLabel: "被引 {heat}"`），配置免费 `S2_API_KEY` 后把 `enabled` 改为 `true` 即可（请求会自动带 `x-api-key`） |
| `the-batch` | newsletter / rsshub | 官方已无 RSS；走 RSSHub 路由 `/deeplearning/the-batch`，公共 `rsshub.app` 返回 403（Cloudflare 人机验证）；自建 RSSHub 并设置 `RSSHUB_BASE_URL` 后开启 |

> 启用/未启用状态与原因以仓库内 `sources.yaml` 的注释与开关为准。

### 自建 RSSHub（可选）

公共 `rsshub.app` 实例对 GitHub Actions 出口 IP 常返回 403。需要 `type: rsshub` 的源（如 The Batch）时，自建实例并把地址填入 `RSSHUB_BASE_URL`：

```powershell
docker run -d --name rsshub -p 1200:1200 diygod/rsshub
```

本地填 `RSSHUB_BASE_URL=http://localhost:1200`，云端填实例的公网地址（GitHub Actions 需可访问）。

> 启用 AI 摘要还需 `sources.yaml` 的 `daily.aiSummary.enabled: true`（当前已为 `true`），与环境变量 `ENABLE_AI_SUMMARY` 同时满足才会调用 LLM；`daily.topPerGroup` 当前为 `10`（每组取前 10 条生成逐条摘要与日报正文，今日要点每组取前 2 条）。

## AI 摘要配置（可选）

不配置任何变量时，`npm run daily` 只做纯标题聚合，不影响抓取与站点。

### 云端（GitHub Actions Secrets）

在仓库 **Settings → Secrets and variables → Actions** 添加：

| Secret | 说明 |
|---|---|
| `ENABLE_AI_SUMMARY` | `1` 或 `true` 启用（大小写不敏感）；其他值（或未设置）关闭 |
| `LLM_BASE_URL` | OpenAI 兼容端点，如 `https://api.deepseek.com/v1` |
| `LLM_API_KEY` | API key |
| `LLM_MODEL` | 模型名，如 `deepseek-chat` |
| `RSSHUB_BASE_URL` | 可选，自建 RSSHub 实例地址（`fetch` 步骤使用） |
| `S2_API_KEY` | 可选，Semantic Scholar 免费 API key（开启该源时由 `fetch` 步骤使用） |

### 本地

复制 `.env.example` 为 `.env`（已被 `.gitignore` 忽略）并填写；`npm run fetch` 与 `npm run daily` 都会自动读取项目根目录的 `.env`（不覆盖已存在的环境变量）。也可以直接用 PowerShell 环境变量：

```powershell
$env:ENABLE_AI_SUMMARY = '1'
$env:LLM_BASE_URL = 'https://api.deepseek.com/v1'
$env:LLM_API_KEY = 'sk-...'
$env:LLM_MODEL = 'deepseek-chat'
npm run daily
```

### 行为说明（与 `scripts/generate-daily.ts` / `scripts/lib/ai-summary.ts` 一致）

- **逐条摘要**：每组按排序（`heatScore` 降序 → `publishedAt` 降序 → `id`）取前 `topPerGroup` 条中 `summary` 为空且缓存未命中的条目，每组一次批量 LLM 调用，返回 JSON 数组 `[{"index":1,"summary":"..."}]`；要求条数齐全、每条 ≤60 字，才回填 `summary` 并标 `summarySource: "ai"`。**已有摘要的条目不覆盖**（保留原文并标 `summarySource: "feed"`）。
- **今日概要**：一次调用基于今日要点（每组前 2 条，优先不同源）的标题与来源生成 80-200 字中文概要，写入 `docs/daily/YYYY-MM-DD.md` 的 `## 今日概要` 节（生成失败则省略该节）。
- **缓存**：`data/ai-cache.json` 结构为 `{ [itemId]: summary, overview: { date, text } }`；命中缓存的条目/当天概要不再重复调用 LLM，缓存文件随 `data/` 一起提交。
- **防编造约束**：Prompt 要求仅依据给定标题与来源撰写，不得补充标题中未出现的事实、数字或结论，不确定时使用中性表述。
- **回写数据**：条目 AI 摘要会写回 `data/latest.json` 与当天归档（只更新 `summary` / `summarySource`），前端条目列表即可显示 AI 摘要；"今日概要"仅在每日 Markdown 中（站点日报页展示）。
- **失败降级**：缺配置、超时（单次请求 60s，失败重试 1 次）、HTTP 错误或解析失败时跳过 AI 部分，保留原文摘要与纯标题聚合；AI 环节任何异常都不会中断日报生成。Actions 中 `daily` 步骤失败不阻断已抓数据的提交。

## 部署到 GitHub Pages

1. 在 GitHub 新建仓库并推送 `main` 分支。
2. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. 之后每次 push 到 `main`（包括 `fetch` workflow 提交的新数据）都会触发 `.github/workflows/pages.yml`：
   - `build` job：`npm ci` → `npm run build`（`BASE_PATH=/${{ github.event.repository.name }}`、`SITE_URL=https://${{ github.repository_owner }}.github.io`）→ `configure-pages` → 上传 `dist/` 作为 Pages artifact；
   - `deploy` job：部署到 `github-pages` 环境。
4. 定时抓取由 `.github/workflows/fetch.yml` 负责（每 2 小时 `0 */2 * * *` + 手动 `workflow_dispatch`，`concurrency` 组 `fetch-data` 串行、不取消进行中的任务）：`npm ci` → `npm run fetch` → `npm run daily`（`continue-on-error`，失败不阻断）→ 门禁 `npm run typecheck` / `npm run test` / `npm run build`（用本轮新数据）→ 有变更才 `git pull --rebase --autostash` 后提交 `data/` 与 `docs/daily/` 并 push。采集步骤或门禁失败则不提交。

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
npm run test         # node:test 单元测试（tests/*.test.ts，5 个文件）
npm run build        # Astro 构建（验证数据契约与前端兼容）
npm run diagnose     # 数据健康诊断（默认始终退出 0，打印 WARN）
npm run diagnose:strict   # 有 WARN 时退出码 1
```

- `fetch.yml` 在提交前依次跑 `typecheck` / `test` / `build`（用本轮新数据），任一失败则不提交，保证仓库数据与前端始终可构建。
- `diagnose` 输出：总条目、源数量与状态（ok / stale / fail）、源 `itemCount` 合计（归属贡献数，可大于条目数）、无 URL 与非 http(s) URL 计数、`heat` 为 null 计数、数据日期对应的每日 MD 是否存在、逐源明细（`itemCount` / `contributed` / `primary` 等）、group stats、各 host 分布 top 15、源域名直链统计（RSS 发布方链向自家域名属正常，只有聚合站 Techmeme/AIHOT/Trendshift 自链才报 WARN）、摘要来源与跨源合并条目统计。

## 已知限制

- **第三方镜像/非官方端点可能失效**：机器之心走知乎第三方镜像 `rss.lilydjwg.me`，Cool Papers（`papers.cool`）与 arXiv Atom API 均依赖第三方服务，可能随时变更或限流；失败时该源会标 `stale` / `fail`，不影响其他源。
- **HTML 解析需维护**：GitHub Trending、Trendshift、HotRepo、AIBase、AI工具集等页面结构由上游决定，改版后需同步更新 `scripts/lib/sources.ts` 中的解析器。
- **JSON API 非正式契约**：Hacker News（Algolia）、HelloGitHub、HF Daily Papers、alphaXiv、AIHOT 等接口字段变化时需更新对应 adapter。
- **公共 RSSHub 403**：`rsshub.app` 对 Actions IP 常返回 403，依赖 RSSHub 的源需自建实例并配置 `RSSHUB_BASE_URL`。
- **原始热度不可跨源比较**：只用于 `heatScore` 源内排名与 `heatLabel` 展示。
- **本地偏好不跨设备**：主题、隐藏源、已读状态仅存于当前浏览器 `localStorage`。
- **数据新鲜度取决于定时任务**：仓库 Actions 的 schedule 可能有延迟；需要立即更新时手动触发 `fetch` workflow。
- **未启用的源**：`sources.yaml` 中 `enabled: false` 的 3 个源（`newsminimalist`、`semantic-scholar`、`the-batch`）未接入抓取，开启前需确认端点/密钥可用（见上文清单与 `sources.yaml` 注释）。

## License

见 [LICENSE](LICENSE)。
