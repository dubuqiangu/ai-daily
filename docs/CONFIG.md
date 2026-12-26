# 配置参考（信息源、环境变量与 Secrets）

本文是**配置类事实的唯一权威来源**：信息源字段与预设、当前源清单与调研结论、RSSHub、AI 概要环境变量、GitHub Actions Secrets。数据字段与计算规则见 [contract.md](contract.md)，工作流与排障见 [OPERATIONS.md](OPERATIONS.md)。

## 配置总览

| 配置对象 | 位置 | 用途 |
|---|---|---|
| 信息源、过滤预设、每日摘要配置 | 根目录 [sources.yaml](../sources.yaml) | 增删/隐藏源、源内过滤、`heatMode`、`daily.topPerGroup` 等 |
| 本地密钥与可选环境变量 | 项目根 `.env`（由 `.env.example` 复制，已被 `.gitignore` 忽略） | 本地 `npm run fetch` / `npm run daily` 自动读取，不覆盖已存在的环境变量 |
| 云端密钥 | GitHub 仓库 **Settings → Secrets and variables → Actions** | `fetch.yml` 通过 `secrets.*` 注入同名环境变量 |
| 构建期站点参数 | 环境变量 `BASE_PATH` / `SITE_URL` | `astro.config.mjs` 注入；工作流自动设置，本地默认留空 |

## 环境变量（`.env`）

复制 `.env.example` 为 `.env` 后填写：

- PowerShell：`Copy-Item .env.example .env`
- bash：`cp .env.example .env`

`.env.example` 默认 `ENABLE_AI_SUMMARY=0`；启用 AI 概要需把 `ENABLE_AI_SUMMARY` 改为 `1` 并填写 `LLM_*`。

| 变量 | 说明 |
|---|---|
| `ENABLE_AI_SUMMARY` | `1` 或 `true` 启用（大小写不敏感）；其他值或未设置即关闭。与 `sources.yaml` 的 `daily.aiSummary.enabled: true`（当前已为 `true`）同时满足才会调用 LLM |
| `LLM_BASE_URL` | OpenAI 兼容端点；当前实测 `https://ai.furry.vg/v1`（furryvg-nim） |
| `LLM_API_KEY` | API key；未设置时本地与 workflow 都会回退读取 `FURRYVG_NIM_API_KEY` |
| `LLM_MODEL` | 模型名；当前实测 `z-ai/glm-5.3-flash`（reasoning 模型：响应会先消耗一部分 `max_tokens` 输出 `reasoning_content`，仅用于诊断，不当作概要；`scripts/lib/ai-summary.ts` 已为逐条概要预留 `max(800, 条目数×200)`（上限 6000）、今日概要预留 4000） |
| `RSSHUB_BASE_URL` | 可选，自建 RSSHub 实例地址（`type: rsshub` 的源使用，`fetch` 步骤读取） |
| `S2_API_KEY` | 可选，Semantic Scholar 免费 API key（开启 `semantic-scholar` 时由 `fetch` 步骤使用，请求自动带 `x-api-key`） |
| `FETCH_USER_AGENT` | 可选，覆盖抓取请求的 `User-Agent`（`scripts/lib/http.ts` 的 `resolveUserAgent`：显式 `options.userAgent` > 该环境变量（trim 非空）> 默认 `ai-daily-fetcher/1.0 (+https://github.com/dubuqiangu/ai-daily)`）。默认 UA 可被源站识别与放行；仅个别源拦截该 UA 时临时覆盖，无需改代码。`.env` 会加载任意合法键（未在 `.env.example` 预置，需要时手动追加）；云端 `fetch.yml` 当前**未**注入该变量，需在 `Fetch sources` 步骤的 `env` 里自行添加 `FETCH_USER_AGENT`（或在仓库 Settings → Secrets and variables → Actions 配置后引用） |

`BASE_PATH` / `SITE_URL` 仅构建期使用：`BASE_PATH` 为子路径前缀（项目站为 `/<仓库名>`），`SITE_URL` 为站点源（如 `https://<owner>.github.io`）；两者未配置时站点输出相对路径并跳过 canonical / JSON-LD（详见 [contract.md](contract.md#构建期静态端点)）。

抓取请求的 `User-Agent` 由 `scripts/lib/http.ts` 统一解析：显式 `options.userAgent` > 环境变量 `FETCH_USER_AGENT`（trim 非空）> 默认 `ai-daily-fetcher/1.0 (+https://github.com/dubuqiangu/ai-daily)`。默认 UA 可被源站识别与放行；仅个别源拦截该 UA 时用 `FETCH_USER_AGENT` 临时覆盖。本地可在 `.env` 追加（`loadDotEnv` 会读取任意合法键）；云端 `fetch.yml` 当前未注入该变量，需在 `Fetch sources` 步骤的 `env` 中自行添加。

## GitHub Actions Secrets

仓库当前**未配置** `ENABLE_AI_SUMMARY` / `LLM_*` Secrets，因此 CI（`fetch.yml`）生成的日报不含 `## 今日概要` 与逐条 AI 概要，`data/latest.json` 中 `summarySource === "ai"` 为 0 条；站点在 AI 概要缺失时按分组与要点确定性整理总览（展示「根据本期分组与要点数据整理」）。需要 CI 生成 AI 内容时，在仓库 **Settings → Secrets and variables → Actions** 添加：

| Secret | 说明 |
|---|---|
| `ENABLE_AI_SUMMARY` | `1` 或 `true` 启用（大小写不敏感）；其他值（或未设置）关闭 |
| `LLM_BASE_URL` | OpenAI 兼容端点；当前实测 `https://ai.furry.vg/v1` |
| `LLM_API_KEY` | API key；未设置时 workflow 回退读取 `FURRYVG_NIM_API_KEY` |
| `LLM_MODEL` | 模型名；当前实测 `z-ai/glm-5.3-flash` |
| `RSSHUB_BASE_URL` | 可选，自建 RSSHub 实例地址（`fetch` 步骤使用） |
| `S2_API_KEY` | 可选，Semantic Scholar 免费 API key（开启该源时由 `fetch` 步骤使用） |

## AI 概要（可选）

不配置任何变量时，`npm run daily` 只做纯标题聚合（日报条目仍会截断摘要与转义），不影响抓取与站点。`sources.yaml` 的 `daily` 段控制输出目录与条数：

```yaml
daily:
  outputDir: docs/daily          # 每日 MD 输出目录（YYYY-MM-DD.md，Asia/Shanghai 日期，每次运行覆盖写当天）
  topPerGroup: 10                # 每组取前 N 条进摘要（AI 逐条概要只对其中缺摘要的条目调用）
  aiSummary:
    enabled: true                # 由环境变量 ENABLE_AI_SUMMARY 开关覆盖（本地自动读取项目根 .env）
```

### 行为说明（与 `scripts/generate-daily.ts` / `scripts/lib/ai-summary.ts` 一致）

- **逐条概要**：每组按排序（`heatScore` 降序 → `publishedAt` 降序 → `id`）取前 `topPerGroup` 条中 `summary` 为空且缓存未命中的条目，每组一次批量 LLM 调用，返回 JSON 数组 `[{"index":1,"summary":"..."}]`；要求条数齐全、每条 ≤60 字，才回填 `summary` 并标 `summarySource: "ai"`。**已有原文摘要的条目不覆盖**（保留原文并标 `summarySource: "feed"`）；已是 `summarySource: "ai"` 的条目在后续运行中保持 `ai`，不会被改标。
- **今日概要**：一次调用基于今日要点（每组前 2 条，优先不同源）的标题与来源生成 2-3 句完整的中文句子（提示词要求约 120-220 字、每句以句号/问号/叹号结束、不写 Markdown 标题或列表），写入 `docs/daily/YYYY-MM-DD.md` 的 `## 今日概要` 节（生成失败则省略该节）。输出经纯函数 `clampOverviewAtSentenceBoundary(text, 240)`（`scripts/lib/text.ts`）清洗与裁剪：不超过 240 字原样返回；超长时裁到上限内最后一个句末标点（。！？；!?;，含紧跟的引号/括号）保持整句；无句末标点时按最后一个逗号/顿号收束并补「。」；连逗号都没有则保留整段——**绝不从句子中间截断并追加「…」**。保留 ≥20 字的最短校验（过短会重试）。
- **缓存**：`data/ai-cache.json` 结构为 `{ [itemId]: summary, overview: { date, text } }`；命中缓存的条目/当天概要不再重复调用 LLM，缓存文件随 `data/` 一起提交。
- **防编造约束**：Prompt 要求仅依据给定标题与来源撰写，不得补充标题中未出现的事实、数字或结论，不确定时使用中性表述。
- **回写数据**：条目 AI 概要会写回 `data/latest.json` 与当天归档（只更新 `summary` / `summarySource`），前端条目列表即可显示；「今日概要」仅在每日 Markdown 中（站点日报页与首页日报卡展示，若该期生成了该节）。
- **失败降级**：缺配置、超时（单次请求 60s，失败重试 1 次）、HTTP 错误或解析失败时跳过 AI 部分，保留原文摘要与纯标题聚合；AI 环节任何异常都不会中断日报生成。Actions 中 `daily` 步骤失败不阻断已抓数据的提交。

## sources.yaml 结构

`sources.yaml` 顶部注释写明「信息源配置 —— 增删/显隐源只需改这个文件」。顶层三个键：`filterPresets`（过滤预设）、`sources`（源列表）、`daily`（每日摘要配置）。加载时 `scripts/lib/config.ts` 做结构校验（含 `site` 必填且为合法 http(s) URL），配置写错会直接非零退出并列出问题。

### 源字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 唯一 ID，出现在 `item.sourceId` 与 `item.id` 前缀 |
| `label` | 是 | 展示名（页面与日报中显示） |
| `group` | 是 | `github` / `ai-news` / `official` / `papers` / `newsletter` / `cn` |
| `type` | 是 | `rss` / `rsshub` / `json` / `html` |
| `url` | 是 | 抓取端点 |
| `site` | 是 | 给用户点击的官网/榜单页（不是 feed 端点；必须是合法 http/https URL） |
| `enabled` | 是 | `false` = 抓取时跳过，页面上也不出现；删除条目则完全移除 |
| `filterPreset` | 否 | 引用顶部 `filterPresets` 的预设名 |
| `filter` | 否 | 源级过滤配置，同名键覆盖预设 |
| `fieldMap` | 否 | 仅 `genericJsonAdapter` 使用，点号路径取字段 |
| `heatMode` | 否 | `cumulative` = 累计型热度（源级配置，不是 filter 键），见下 |

### 过滤键（`filter` / `filterPresets` 项）

| 键 | 说明 |
|---|---|
| `maxAgeDays` | 丢弃发布时间早于 N 天的条目；榜单类源（`github-trending`、`trendshift`、`hotrepo`）没有发布时间，不做 `maxAgeDays` 过滤 |
| `includeKeywords` | 仅保留标题或摘要命中任一关键词的条目（ASCII 词按非字母数字边界匹配、大小写不敏感，不会把 mail/wait 当成 AI；中文等直接子串匹配） |
| `excludeKeywords` | 标题或摘要命中任一关键词即丢弃 |
| `skipUndated` | `true` 时丢弃没有 `publishedAt` 的条目 |

### 热度模式 `heatMode: cumulative`

- 在 `sources.yaml` 的源配置上声明 `heatMode: cumulative`（`data/latest.json` 的 `sources[]` 也会带上同名字段）：表示该源热度是**累计型指标**（累计点击、被引次数等随时间只增不减的量）。
- 目前 `hellogithub`（累计点击，`heatLabel` 形如 `累计点击 3832`）与未启用的 `semantic-scholar`（被引次数，`heatLabel` 形如 `被引 N`）属于累计型。
- 契约行为：条目的 `heat` / `heatLabel` 保留用于展示，但 `heatScore = null`；因此**不参与源内名次分与跨源热榜（全站热门 Top 10 日榜与周榜），也不参与每日要点/分组排序的名次分（这些条目按发布时间参与时间排序）**，避免几周前的旧条目凭累计数字霸占「今日热度」；周榜中这类条目 `scoredDays = 0`，保留在候选池未计分段按发布时间展示。
- **信息聚焦榜**：累计型条目不会获得热度分（聚焦分的热度项记 0），但仍可因多来源共现、首发、时效等入选聚焦榜。
- 实现位置：`computeHeatScores(items, cumulativeSourceIds)` 跳过累计源；`fetch-all.ts` 在最终输出和 `stale` 回填时都会把累计源条目的 `heatScore` 置为 `null`；跨源合并时累计源不会压过非累计源（详见 [contract.md](contract.md#规则v2-修订)）。
- 2026-12-20 实测：`hellogithub` 抓取 20 条 → 过滤后 5 条 AI 相关条目，均保留 `heatLabel`（如 `累计点击 3832`）且 `heatScore` 为 `null`。

### 来源官网外链

`sources.yaml` 与 `data/latest.json` 的 `sources[]` 都含必填 `site`。前端所有展示来源名的位置都从 `sources[].site` 渲染外链（`target="_blank" rel="noopener noreferrer"`），并用 `isSafeExternalUrl` 守卫，缺失或非法时回退纯文本：信息源筛选面板、条目行（标题是主链接，来源名是独立官网链接，互不嵌套 `<a>`）、全站热门榜、日报条目行、今日日报卡片、失败来源卡、来源条目数图表（Y 轴来源名与 Tooltip）、聚焦榜条目来源名、首页右栏「数据概况」的最热条目来源名；日报 Markdown 回退渲染的站外链接由 `astro.config.mjs` 的 `rehypeDailyExternalLinks` 插件统一补 `target/rel`。

### 仅隐藏（不重新抓取）

站点侧栏的「信息源筛选」面板（`SourcePanel`，标题固定为 `SOURCE_PANEL_TITLE = "信息源筛选"`）可对单个源开关显隐，偏好保存在当前浏览器的 `localStorage`（`aidaily:*` 键），只影响本机、不跨设备、不影响抓取与他人。隐藏源与已读状态只立即作用于 React 客户端列表——首页「全站热门 Top 10」（`TopBoard`）与分组页列表（`FeedList`）；**信息聚焦榜、分组卡片、首页「今日日报」卡与日报页均为构建期快照，不随隐藏源或已读状态变化**。

### 当前过滤预设（以 `sources.yaml` 为准）

`sources.yaml` 顶部定义六个过滤预设：

| 预设 | 规则 | 用于 |
|---|---|---|
| `ai-news-keywords` | `maxAgeDays: 14` + AI 关键词白名单（AI/LLM/GPT/OpenAI/Anthropic/Claude/模型/大模型/智能体/芯片/agent/transformer 等） | `hacker-news`、`techmeme`（综合科技源只留 AI 相关）；`meta-newsroom`（综合新闻，必须按 AI 关键词过滤） |
| `newsletter-recent` | `maxAgeDays: 21` | `tldr-ai`、`rundown-ai`、`bens-bites`、`the-neuron`、`techpresso`、`the-ai-report`、`mindstream`、`alphasignal`、`latent-space`（以及未启用的 `the-batch`） |
| `newsletter-weekly` | `maxAgeDays: 35`（周更源两期之间不被清空） | `import-ai` |
| `papers-recent` | `maxAgeDays: 14` | `hf-papers`、`alphaxiv`、`papers-cool`、`arxiv`（以及未启用的 `semantic-scholar`） |
| `cn-recent` | `maxAgeDays: 7`（不加关键词白名单，避免漏中文 AI 新闻） | `jiqizhixin`、`qbitai`、`aibase`、`ai-bot`；`aiguanchao` 复用其 7 天窗口并叠加中文 AI 白名单 |
| `official-recent` | `maxAgeDays: 30` | 官方博客 `elevenlabs-blog`、`ai2-blog`、`suno-blog`、`github-ai-ml` 与全部 14 个官方 YouTube 频道（以及未启用的 `x-openai`、`weibo-moonshot`、`bili-moonshot`）；高频官方源在源级用 `filter.maxAgeDays` 收窄（14/21 天），低频源在源级放宽（`microsoft-research` / `cursor-changelog` / `apple-ml` 为 45 天；预设本身 `maxAgeDays: 30`，`sources.yaml` 第 68 行注释已同步为「低频源放宽到 30 天」） |

其他源级 `filter` 覆盖：

- `aiguanchao`：在 `cn-recent` 基础上加中文 AI 关键词白名单（AI/人工智能/大模型/智能体/OpenAI/Claude/Gemini/DeepSeek/Qwen/豆包/多模态/算力/芯片/英伟达/具身智能/推理/训练/论文等）与 `excludeKeywords`（`CVE`、`RCE`、`IIS` 等），用于剔除综合 feed 里的纯漏洞公告与政务人事噪声（2026-12-19 实测：抓取 50 条 → 过滤后保留 15 条 AI 相关；刻意不排除「漏洞/补丁」以免误杀 AI 安全新闻）。
- `hellogithub`：`heatMode: cumulative`（累计点击）；`maxAgeDays: 30` + AI 关键词白名单（AI/大模型/模型/机器学习/深度学习/神经网络/强化学习/智能体/agent/LLM/GPT/OpenAI/Claude/ChatGPT/Gemini/DeepSeek/Qwen/通义/Kimi/开源模型/算力/芯片/具身/机器人/生成式/多模态），只保留 AI 相关项目（2026-12-20 实测：抓取 20 条 → 30 天窗口 + 关键词白名单后保留 5 条）。
- `hacker-news`：2026-12-20 实测给 Algolia URL 加 `hitsPerPage=50` 后抓取 30 条（原 20 条），但经 `ai-news-keywords` 过滤后仍为 6 条，无实际效果，已恢复原 URL `https://hn.algolia.com/api/v1/search?tags=front_page`。
- `aihot`、`marktechpost`：`maxAgeDays: 14`。
- 官方博客（`official` 分组）：`openai-news`（feed 1492 条 ~918KB，必须收窄）、`huggingface-blog` 用 `maxAgeDays: 14`；`anthropic-claude`、`google-deepmind`、`google-ai-blog`、`google-research`、`nvidia-blog`、`mistral-blog`、`aws-ml` 用 `21`；`microsoft-research`、`cursor-changelog`、`apple-ml` 三个低频源放宽到 `45`；`meta-newsroom` 是综合新闻，用 `filterPreset: ai-news-keywords`；其余官方博客与全部官方 YouTube 频道用 `official-recent`（30 天）。
- 榜单类源（`github-trending`、`trendshift`、`hotrepo`）没有发布时间，不做 `maxAgeDays` 过滤。

### 新增源示例（零代码：RSS / Atom / RSSHub）

```yaml
- id: my-source            # 唯一 ID（出现在 item.sourceId 与 item.id 前缀）
  label: 我的源            # 展示名（页面与日报中显示）
  group: ai-news           # github | ai-news | official | papers | newsletter | cn
  type: rss                # rss | rsshub | json | html
  url: https://example.com/feed.xml   # 抓取端点
  site: https://example.com           # 必填：给用户点击的官网/榜单页（合法 http/https）
  enabled: true
  filterPreset: newsletter-recent     # 可选：引用顶部 filterPresets 预设
  filter:                             # 可选：源级覆盖
    maxAgeDays: 14
  heatMode: cumulative                # 可选：累计型热度（保留 heat/heatLabel，但 heatScore=null）
```

- `type: rss`：直接抓取并解析 RSS/Atom（`rss-parser`；`techmeme` 从描述中提取外链、`papers-cool` 把链接重写为 arXiv abs）。
- `type: rsshub`：RSSHub 路由；若设置了环境变量 `RSSHUB_BASE_URL`，请求域名会替换为自建实例（`url` 保留默认路由路径即可）。

### 新增 JSON / HTML 源

- `type: json`：内置结构的源（`hacker-news`、`hellogithub`、`hf-papers`、`alphaxiv`、`aihot`）有专用 adapter，位于 `scripts/lib/sources.ts`。其他 JSON 源走通用 `genericJsonAdapter`：
  - 列表默认从顶层数组或 `items` / `data` / `results` / `papers` / `hits` / `records` / `articles` 字段提取；
  - 可用 `fieldMap` 按点号路径映射字段：`title`、`url`、`heat`、`publishedAt`、`summary`、`heatLabel`（未配置时默认取同名 `title` / `url` / `heat` / `publishedAt` / `summary`；`heatLabel` 支持 `{heat}` 占位符，如 `"被引 {heat}"`）。
  - 结构特殊（嵌套、需要二次请求、链接重写等）则需在 `scripts/lib/sources.ts` 增加专用 adapter。
- `type: html`：需要解析逻辑，目前已在 `scripts/lib/sources.ts` 实现 `github-trending`、`trendshift`、`hotrepo`、`aibase`、`ai-bot` 五个解析器；新增其他 HTML 源需先补解析器，否则该源会被记为失败（`html 源 <id> 解析器未实现`）。

新增源前建议先本地 `npm run fetch` 确认端点与解析结果；`sources.yaml` 加载时会做结构校验（含 `site` 必填且为合法 http(s) URL），配置写错会直接非零退出并列出问题。

## 当前源状态（以 sources.yaml 为准）

当前（2026-12-25 配置，2026-12-26 数据）**启用 58 个**（原 27 个 + 新增官方 31 个），另有 **6 个未启用**，共 64 个。各源实测数据以 `data/latest.json` 为准；下表的「当轮 N 条」是 2026-12-20 快照（27/27 全部 `ok`、共 473 条），仅作量级示例，随每次抓取变化。2026-12-26 最新快照为 792 条 / 58 源：45 个正常、13 个沿用上次（12 个官方 YouTube 频道 `yt-*` 返回 HTTP 503 + `import-ai` 返回 HTTP 403）、0 个失败。

| 分组 | 来源（id / 类型 / 备注） |
|---|---|
| github（4） | GitHub Trending（`github-trending`, html）、Trendshift（`trendshift`, html）、HelloGitHub（`hellogithub`, json，`heatMode: cumulative` + 30 天 + AI 关键词白名单，2026-12-20 当轮 5 条）、HotRepo（`hotrepo`, html，Nuxt SSR 内嵌榜单，热度=当日新增 star） |
| ai-news（5） | Hacker News（`hacker-news`, json，2026-12-20 当轮 4 条）、Techmeme（`techmeme`, rss，从描述提取原文外链）、AIHOT（`aihot`, json，当轮 50 条）、AI观潮（`aiguanchao`, rss，中文 AI 白名单过滤，当轮 16 条）、MarkTechPost（`marktechpost`, rss） |
| official（31） | 17 个官网博客：OpenAI News（`openai-news`，14 天收窄）、Claude Blog（`anthropic-claude`，官方 feed，`anthropic.com/news/rss.xml` 为 404）、Google DeepMind（`google-deepmind`）、Google AI Blog（`google-ai-blog`）、Google Research（`google-research`）、Microsoft Research（`microsoft-research`，45 天）、NVIDIA Blog（`nvidia-blog`）、Meta Newsroom（`meta-newsroom`，`ai-news-keywords` 关键词过滤）、Mistral Blog（`mistral-blog`，响应头 `text/plain` 但内容是合法 RSS）、Hugging Face Blog（`huggingface-blog`，14 天收窄）、ElevenLabs Blog（`elevenlabs-blog`）、Cursor Changelog（`cursor-changelog`，45 天）、Apple ML Research（`apple-ml`，45 天）、AWS ML Blog（`aws-ml`）、Ai2 Blog（`ai2-blog`）、Suno Blog（`suno-blog`）、GitHub Blog · AI & ML（`github-ai-ml`）；14 个官方 YouTube 频道：OpenAI / Anthropic / Google DeepMind / Microsoft Research / NVIDIA / Hugging Face / Mistral / Cohere / Runway / ElevenLabs / Databricks / Figure / Suno / Qwen（`yt-openai` … `yt-qwen`）。YouTube 走频道 Atom RSS（`/feeds/videos.xml?channel_id=…`），条目链接为 `watch?v=` / `shorts/` 视频页，**无热度**、按发布时间排序；全部 31 个源在 2026-12-25 实测 HTTP 200 可解析且有过滤后条目；2026-12-26 抓取时 12 个 YouTube 频道返回 HTTP 503，沿用上次内容并标 `stale`（`yt-anthropic`、`yt-nvidia` 正常） |
| papers（4） | HF Daily Papers（`hf-papers`, json）、alphaXiv（`alphaxiv`, json）、Cool Papers（`papers-cool`, rss，链接重写到 arXiv，单源上限 30 条，2026-12-20 当轮 47 条）、arXiv cs.AI（`arxiv`, rss/Atom API，`export.arxiv.org/api/query` 30 条，无热度） |
| newsletter（10） | TLDR AI（`tldr-ai`, rss）、The Rundown AI（`rundown-ai`, rss）、Ben's Bites（`bens-bites`, rss）、The Neuron（`the-neuron`, rss，Atom，约 70 万订阅）、Techpresso（`techpresso`, rss，beehiiv，约 80 万订阅）、The AI Report（`the-ai-report`, rss，beehiiv，原 AI Tool Report，约 40 万订阅）、Mindstream（`mindstream`, rss，约 22 万读者）、AlphaSignal（`alphasignal`, rss，约 20 万+ 订阅）、Latent Space（`latent-space`, rss，Substack，含 AINews 日报）、Import AI（`import-ai`, rss，Substack，周更；2026-12-26 抓取返回 HTTP 403，当前标 `stale`、沿用上次 3 条） |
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

## 自建 RSSHub（可选）

公共 `rsshub.app` 实例对 GitHub Actions 出口 IP 常返回 403。需要 `type: rsshub` 的源（如 The Batch）时，自建实例并把地址填入 `RSSHUB_BASE_URL`；官方社交源（`x-openai`、`weibo-moonshot`、`bili-moonshot`）同样依赖自建 RSSHub，其中 X 另需 `TWITTER_AUTH_TOKEN`。

**需本机已安装并启动 Docker**，然后运行：

```powershell
docker run -d --name rsshub -p 1200:1200 diygod/rsshub
```

- 本地：在项目根 `.env` 填 `RSSHUB_BASE_URL=http://localhost:1200`。
- 云端：把实例的公网地址填到仓库 Secrets 的 `RSSHUB_BASE_URL`（GitHub Actions 需可访问）。

## 调研记录（按日期归档）

### 调研清单覆盖审计（2026-12-20）

两轮调研（原始记录：GitHub 热榜/AI 聚合/论文/Newsletter/中文源共核验 70+ 站点、淘汰 18 个）与当时 `sources.yaml` 对照结果：

**已接入并启用（27）**：GitHub 类 GitHub Trending、Trendshift、HotRepo、HelloGitHub；AI 新闻 Hacker News、Techmeme、MarkTechPost、AIHOT、AI观潮；论文 HF Daily Papers、alphaXiv、Cool Papers、arXiv；Newsletter The Rundown AI、TLDR AI、Ben's Bites 及二轮补入的 The Neuron、Techpresso、The AI Report、Mindstream、AlphaSignal、Latent Space、Import AI；中文源 机器之心、量子位、AIBase、AI工具集（调研清单中的中文头部站已全部覆盖）。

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
