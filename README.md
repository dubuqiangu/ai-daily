# ai-daily

每日 AI 资讯聚合站：定时抓取 GitHub 热榜、AI 新闻、官方动态、论文、Newsletter 与中文源，归一化为统一 JSON 契约，生成人可读的每日 Markdown 日报，并以 Astro 静态站发布到 GitHub Pages。

**在线站点：<https://dubuqiangu.github.io/ai-daily/>**

## 文档索引

| 文档 | 内容 |
|---|---|
| [docs/CONFIG.md](docs/CONFIG.md) | `sources.yaml` 字段与过滤预设、当前源清单与调研结论、RSSHub、环境变量（含 `FETCH_USER_AGENT`）、GitHub Actions Secrets |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | `fetch.yml` / `pages.yml` 触发与权限、提交逻辑、抓取重试与可识别 UA、`diagnose` 健康检查、冒烟检查、issue 告警、刷新检查与排障记录 |
| [docs/contract.md](docs/contract.md) | 数据契约 v2（`data/latest.json`、归档、日报 Markdown）、静态端点（含分组 RSS 与来源状态页）、首页周榜与信息聚焦规则 |
| [docs/TESTING.md](docs/TESTING.md) | 测试命令、`tests/` 清单与验收说明 |
| [DESIGN.md](DESIGN.md) | 前端设计规范（Linear 基底 + 翠绿强调色，深/浅两套 token、组件与交互规范） |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | 第 1–20 轮迭代记录、历史数据快照、测试数量与改名历史 |
| [sources.yaml](sources.yaml) | 信息源、过滤预设与每日摘要配置（唯一权威来源） |
| [.env.example](.env.example) | 本地环境变量示例 |

## 特性

- **多源聚合**：RSS / Atom、RSSHub 路由、JSON API、HTML 页面四类源，失败隔离（单源失败不影响其他源），失败源可沿用上一轮数据（`stale`）
- **抓取可靠性**：默认可识别 UA `ai-daily-fetcher/1.0 (+https://github.com/dubuqiangu/ai-daily)`（可用环境变量 `FETCH_USER_AGENT` 覆盖）；仅对 408 / 429 / 5xx 与网络错误 / 超时重试（默认 3 次），有 `Retry-After` 时优先遵守（上限 10 秒），其余 4xx 不重试
- **数据契约 v2**：URL 规范化 + 跨源去重（`matchedSources`）、源内名次分 `heatScore`（0-100）跨源统一排序、累计型热度源（`heatMode: cumulative`）不参与名次分、源状态可观测（`ok` / `stale` / `error`）
- **源内过滤**：时间窗口（`maxAgeDays`）、关键词白名单 / 黑名单（`includeKeywords` / `excludeKeywords`）、丢弃无日期条目（`skipUndated`），支持预设复用
- **可见性**：源失败/陈旧状态、条目来源、原始热度文案（`heatLabel`）与 AI 概要来源（`feed` / `ai`）都可区分
- **来源状态页（`/sources/`）**：纯静态 SSR 页（不挂内容岛），列出最近一次抓取每个信息源的状态徽标（正常 / 沿用上次 / 失败）、官网外链、条目数（含「抓取 N → 保留 M 条」与「沿用 M 条」）、`heatMode: cumulative` 的「累计型指标 · 不计分」标记与错误首行；顶部是启用来源 / 正常 / 沿用上次 / 失败 / 当前条目概览与 6 个分组锚点 `#<group.id>`；入口在页脚「来源状态」、失败来源卡「查看全部来源状态 →」、`/about/#about-sources` 与分组页头部
- **可选 AI 概要**：OpenAI 兼容端点，只为空摘要条目补一句中文概要、生成「今日概要」，带 `data/ai-cache.json` 缓存、防编造约束与失败降级（配置见 [docs/CONFIG.md](docs/CONFIG.md)）
- **每日 Markdown 日报**：`docs/daily/YYYY-MM-DD.md`，条目摘要按标点边界截断到约 150 字并做 Markdown 转义
- **结构化日报页**：`/daily/`（最新一期）与 `/daily/YYYY-MM-DD/`（历史归档）在构建期解析 Markdown 为结构化视图，解析失败回退原始 Markdown
- **信息聚焦**：首页默认先展示聚焦榜（今日 8 / 本周 10 / 本月 12 条），按源内名次分、多来源共现、持续在榜与时效综合排序，同一事件只留 1 条；聚类阈值 0.6 不变，极短标题（任一侧总 token < 3）不参与聚类，短标题被长标题完整包含时按 containment（≥ 0.85，且较短侧与交集各 ≥ 4 token）合并，聚类分词前剥离 28 个白名单出版方的尾部后缀（如「 - TechCrunch」）；规则见 [docs/contract.md](docs/contract.md#信息聚焦)
- **全站搜索（`/search/`）**：构建期生成静态索引 `/search-index.json`，React 岛屿 + 分组筛选（全部 / GitHub / 新闻 / 官方 / 论文 / Newsletter / 中文），`?q=` / `?group=` 写入地址栏可分享，结果行复用 `ItemRow`，无 JS 时 `<noscript>` 给出导航与前 10 条热门兜底；搜索页 `noindex` 且不在 `sitemap.xml` 中
- **纯静态**：无数据库、无服务端；构建时读取 `data/latest.json` 与 `docs/daily/`，支持子路径部署（GitHub Pages 项目站）；访问时无法服务端重新抓取，数据更新由 GitHub Actions 或本地脚本完成
- **静态站刷新检查**：构建期产出 `/meta.json`（仅抓取时间与计数），页面头部「刷新」按钮与过期提示可检查是否有新版本；有新版本时带缓存破坏参数重新加载当前页
- **SEO 与订阅**：`/rss.xml`（每日摘要，最近 30 期）、6 个分组 RSS `/group/<id>/rss.xml`（每组按契约 v2 排序取前 30 条，分组页 `<head>` 额外声明本组 RSS 的 `alternate` 链接）、`/sitemap.xml`（聚焦首页、6 个分组、`/daily/`、各期日报、`/sources/` 与 `/about/`，当前 18 个地址，随日报期数增长）、`/robots.txt`、`/about/` 关于页、`/sources/` 来源状态页、404 页（`noindex`）；`canonical`、Open Graph / Twitter Card（`public/og-image.png` 1200×630）、JSON-LD（WebSite + SearchAction、首页与分组页 CollectionPage + ItemList、日报页 Article）；非 `noindex` 页输出 `<meta name="robots" content="max-image-preview:large">`；仅在配置 `SITE_URL` 时输出绝对 URL（未配置时 `/rss.xml`、分组 RSS 与 `/sitemap.xml` 退回带 `BASE_PATH` 的站内相对路径）
- **自动化**：GitHub Actions 定时抓取（cron `7 */2 * * *`，尽力而为、可能延迟或跳过）、校验、提交数据（支持 `workflow_dispatch` 手动补跑）；push 到 `main` 或 `fetch` 成功完成后（`workflow_run`）自动构建部署 Pages；本地可用 `npm run refresh` 一次完成抓取 + 日报（流程见 [docs/OPERATIONS.md](docs/OPERATIONS.md)）
- **运维可观测**：`node scripts/diagnose.mjs --summary` 输出 GitHub Flavored Markdown 数据健康摘要；`fetch.yml` 失败自动创建/评论 `[ops] 定时抓取失败` issue、恢复后评论并关闭；`pages.yml` 部署后做带缓存破坏参数的冒烟检查（只告警，不改部署结论）

## 技术栈

- **前端**：Astro 5 + React 19 岛屿 + Tailwind CSS 4 + Radix UI，静态导出；视觉遵循根目录 [DESIGN.md](DESIGN.md)（Linear 基底 + 翠绿热度强调色，深色默认 + 浅色两套表面阶梯，不引入新字体包/新 UI 库，继续用 Inter Variable + Noto Sans SC + Tailwind 4 + lucide + Radix）；来源条目数图表为纯 CSS 条形图（不依赖图表库）；`/meta.json` 由 `src/pages/meta.json.ts` 在构建期生成；日报回退 Markdown 经 `rehype-sanitize` 白名单净化，站外链接由 `rehypeDailyExternalLinks` 统一补 `target/rel`
- **数据脚本**：TypeScript（`tsx` 直接运行），`rss-parser`、`yaml`，零数据库；抓取统一走 `scripts/lib/http.ts`（可识别 UA、超时与重试）
- **测试**：`node:test` + `tsx --test`，TypeScript 类型检查 `tsc --noEmit`
- **搜索与 SEO 纯函数**：`src/lib/search.ts` / `seo.ts` / `xml.ts` / `rss.ts` / `sitemap.ts` / `group-rss.ts` 不依赖 Astro 运行时，搜索岛、构建期端点与单测共用同一套实现
- **CI/CD**：GitHub Actions（`fetch.yml` / `pages.yml`）+ GitHub Pages；失败告警通过 issue 跟踪，部署后冒烟检查用 `curl`
- **运行时**：Node.js >= 20（`package.json` 的 `engines.node` 为 `>=20`）

## 快速开始

### 前置

- Node.js >= 20：`node -v` 确认版本（`package.json` 的 `engines` 要求 `>=20`）。
- 下面命令按终端二选一：PowerShell 5.1 不支持 `&&`，PowerShell 块与 bash 块分开写；`<...>` 是占位符，替换成你的实际值。
- 不需要数据库或服务端：`data/` 与 `docs/daily/` 都是仓库内的普通文件，由抓取脚本生成并提交。

### 1. 克隆、安装依赖

PowerShell：

```powershell
git clone <你的仓库地址>        # 例如 https://github.com/<owner>/ai-daily.git
cd ai-daily
node -v                         # 需 >= 20
npm ci                          # 按 package-lock.json 安装；仓库没有 lockfile 时改用 npm install
Copy-Item .env.example .env     # 可选：需要 AI 概要或自建 RSSHub 时再填；.env 已被 .gitignore 忽略
```

bash：

```bash
git clone <你的仓库地址>
cd ai-daily
node -v
npm ci
cp .env.example .env
```

### 2. 启动本地预览

```powershell
npm run dev        # Astro 开发服务器，默认 http://localhost:4321
```

`npm run dev` 读取仓库现有的 `data/latest.json` 与 `docs/daily/`；要重新抓取或生成日报，见下方「常用命令」。

### 3. 环境变量示例（可选）

`.env` 默认 `ENABLE_AI_SUMMARY=0`；启用 AI 概要需把它改为 `1` 并填写 `LLM_*`（详见 [docs/CONFIG.md](docs/CONFIG.md)）。也可以只在当前会话用环境变量：

PowerShell（`$env:` 只在当前会话有效，关闭窗口即失效）：

```powershell
$env:ENABLE_AI_SUMMARY = '1'
$env:LLM_BASE_URL = 'https://ai.furry.vg/v1'
$env:LLM_API_KEY = '<你的 key>'      # 或保留本机已设置的 $env:FURRYVG_NIM_API_KEY
$env:LLM_MODEL = 'z-ai/glm-5.3-flash'
npm run daily
```

bash：

```bash
export ENABLE_AI_SUMMARY=1
export LLM_BASE_URL=https://ai.furry.vg/v1
export LLM_API_KEY='<你的 key>'
export LLM_MODEL=z-ai/glm-5.3-flash
npm run daily
```

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev` | 本地开发服务器（默认 `http://localhost:4321`） |
| `npm run fetch` | 抓取所有启用源 → `data/latest.json` + `data/YYYY-MM-DD.json` |
| `npm run daily` | 读 `latest.json` → 生成 `docs/daily/YYYY-MM-DD.md`（可选 AI 概要） |
| `npm run refresh` | 先 `npm run fetch` 再 `npm run daily`（重新抓取并生成日报） |
| `npm run build` | 构建静态站点到 `dist/` |
| `npm run preview` | 本地预览 `dist/` |
| `npm run typecheck` | TypeScript 类型检查（`tsc --noEmit`） |
| `npm run test` | 单元测试（`tests/*.test.ts`，当前 22 个文件 226 项） |
| `npm run diagnose` | 数据健康诊断（问题以 `WARN:` 打印，退出码 0） |
| `npm run diagnose:strict` | 有告警时退出码 1（CI 门禁用） |
| `node scripts/diagnose.mjs --summary` | 额外输出 GFM 健康摘要（有 `GITHUB_STEP_SUMMARY` 时追加写入，否则打印 stdout） |

`npm run diagnose` 与 `diagnose:strict` 的差异、`--summary` 的输出内容与当前实测状态见 [docs/OPERATIONS.md](docs/OPERATIONS.md#数据健康诊断)；测试清单见 [docs/TESTING.md](docs/TESTING.md)。

## 数据流

```
sources.yaml
  └─ npm run fetch（scripts/fetch-all.ts）
       ├─ data/latest.json              最新快照，前端构建时读取
       └─ data/YYYY-MM-DD.json          当日归档（Asia/Shanghai 日期；本次运行至少一个源成功时覆盖写当天归档）
            └─ npm run daily（scripts/generate-daily.ts）
                 ├─ data/ai-cache.json   AI 概要缓存（仅启用 AI 概要且生成成功时写入/更新）
                 ├─ data/latest.json + 归档（启用 AI 概要时回填 summary / summarySource）
                 └─ docs/daily/YYYY-MM-DD.md
```

抓取编排、URL 规范化与去重、`heatScore`、累计型源、`itemCount` 口径的完整规则见 [docs/contract.md](docs/contract.md)；信息源配置见 [docs/CONFIG.md](docs/CONFIG.md)。

## 当前数据与口径摘要

- **日报期数**：`docs/daily/` 共 8 期（2026-12-19 至 2026-12-26），以最新文件为准；`data/` 对应有 8 份归档与 `latest.json`。
- **当前快照（2026-12-26）**：最新一期 `2026-12-26` 为 792 条 / 58 源（45 个正常、13 个沿用上次 = 12 个官方 YouTube 频道 `yt-*` 返回 HTTP 503 + `import-ai` 返回 HTTP 403、0 个失败；抓取于 2026-12-26T04:58:52Z，上海 12:58）；前一日 `2026-12-25` 为 809 条 / 58 源（58 个源全部正常）。
- **AI 概要**：仓库未配置 `ENABLE_AI_SUMMARY` / `LLM_*` Secrets，`data/latest.json` 中 `summarySource === "ai"` 为 0 条；站点日报页与首页日报卡回退为按分组与要点确定性整理的总览（标注「根据本期分组与要点数据整理」）。
- **数据健康**：当前 13 个源沿用上次（`ok:false, stale:true`），因此 `npm run diagnose:strict` 预期退出 1，普通 `npm run diagnose` 退出 0（详见 [docs/OPERATIONS.md](docs/OPERATIONS.md#数据健康诊断)）。
- **口径要点**（权威定义在 [docs/contract.md](docs/contract.md)）：
  - 6 个分组顺序固定为 `github → ai-news → official → papers → newsletter → cn`，展示名 GitHub 热榜 / AI 新闻 / 官方动态 / 论文 / Newsletter / 中文源。
  - `heatScore` 是源内名次分（0–100，第 1 名 100、第 2 名 90 …，第 11 名起 0），跨源排序统一用 `heatScore` 降序 → `publishedAt` 降序 → `id`；无 `heat` 的条目为 `null`，不以 0 代替。
  - 累计型源（`heatMode: cumulative`，如 HelloGitHub 累计点击、Semantic Scholar 被引）保留 `heat` / `heatLabel` 展示，但 `heatScore = null`，不参与名次分与跨源热榜（全站热门日榜/周榜）；信息聚焦榜仍可因多来源共现 / 首发 / 时效入选，热度分记 0。
  - `itemCount` 是归属贡献数（主来源 + `matchedSources`），`sum(itemCount)` 可以大于 `items.length`。
  - Newsletter、中文源与官方动态暂未提供排名分，不进入按热度日榜、不计入周榜累计分；把分组切到这三组时改为按发布时间排列（与 `TopBoard` 说明行、DESIGN.md、docs/contract.md 一致）。
  - 首页周榜把近 7 天归档里同 URL 每天的 `heatScore` 累加为 `totalScore`；信息聚焦榜每日 8 / 每周 10 / 每月 12 条，聚焦分 ≥ 30 才入选，达标不足不补。
  - 分组 RSS（`/group/<id>/rss.xml`）每组按契约 v2 排序（`heatScore` 降序 → `publishedAt` 降序 → `id`）取前 30 条，`description` 为「来源：<label>。」+ 摘要（截 300 字），`pubDate` 取 `publishedAt`、缺失或非法回退 `generatedAt`；分组无条目仍输出合法空频道。

## 配置

- **信息源**：增删/隐藏源只改 [sources.yaml](sources.yaml)。字段说明、`filterPresets`、`heatMode`、新增源示例、当前源清单（启用 58 / 未启用 6）与调研结论见 [docs/CONFIG.md](docs/CONFIG.md)。
- **本地环境变量**：复制 `.env.example` 为 `.env` 后填写（`.env` 已被 `.gitignore` 忽略）。`ENABLE_AI_SUMMARY=1` + `LLM_BASE_URL` / `LLM_API_KEY`（或 `FURRYVG_NIM_API_KEY`）/ `LLM_MODEL`；可选 `RSSHUB_BASE_URL`、`S2_API_KEY`、`FETCH_USER_AGENT`（覆盖默认可识别 UA）。行为说明见 [docs/CONFIG.md](docs/CONFIG.md#ai-概要可选)。
- **云端 Secrets**：GitHub 仓库 **Settings → Secrets and variables → Actions**，变量表见 [docs/CONFIG.md](docs/CONFIG.md#github-actions-secrets)。
- **自建 RSSHub**：需本机已安装并启动 Docker；本地把实例地址填到项目根 `.env` 的 `RSSHUB_BASE_URL`，云端填到仓库 Secrets 的同名项（命令与说明见 [docs/CONFIG.md](docs/CONFIG.md#自建-rsshub可选)）。

## 部署到 GitHub Pages

在线站点：<https://dubuqiangu.github.io/ai-daily/>（本仓库 `pages.yml` 的默认部署结果；fork 或自定义域名后换成自己的地址）。

### 路径 A：新建仓库（从零部署）

在 GitHub 新建空仓库，然后在本地仓库根目录执行（PowerShell 与 bash 通用）：

```powershell
git init
git add -A
git commit -m "chore: initial commit"
git branch -M main
git remote add origin <你的仓库地址>
git push -u origin main
```

然后：

1. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 在 **Actions** 页确认 `fetch` 与 `pages` workflow 已启用；可先手动 **Run workflow**（`pages`）验证部署。
3. 之后 `push` 到 `main`、Actions 页手动 `workflow_dispatch`，或 `fetch` workflow 成功完成（`workflow_run`）都会触发 `.github/workflows/pages.yml` 构建并部署。`pages.yml` 自动注入 `BASE_PATH=/${{ github.event.repository.name }}` 与 `SITE_URL=https://${{ github.repository_owner }}.github.io`。
4. 定时抓取由 `.github/workflows/fetch.yml` 负责（cron `7 */2 * * *` 触发，也支持手动 `workflow_dispatch`；GitHub schedule 为尽力而为，可能延迟或跳过）。工作流步骤、权限、提交逻辑与告警见 [docs/OPERATIONS.md](docs/OPERATIONS.md)。

### 路径 B：fork 已有仓库

1. 在 GitHub 上 **Fork** 本仓库。
2. 在自己仓库的 **Actions** 页点击启用 workflows（fork 仓库默认需要手动确认）。
3. **Settings → Pages → Source** 选择 **GitHub Actions**。
4. **Actions → pages → Run workflow** 手动跑一次验证部署；需要立刻刷新数据时 **Actions → fetch → Run workflow**。
5. fork 仓库的 `schedule` 可能默认处于关闭状态：到 **Actions** 页启用 `fetch` 的定时任务（或每次手动触发）。定时任务有延迟属正常。
6. 部署路径按仓库名计算（见路径 A 第 3 步）；若仓库名是 `<owner>.github.io` 或使用自定义域名，按下方「用户站 / 自定义域名」调整。

### 本地验证子路径构建

PowerShell（`$env:` 只在当前会话有效）：

```powershell
$env:BASE_PATH = '/ai-daily'
$env:SITE_URL = 'https://example-user.github.io'
npm run build
npm run preview
```

bash：

```bash
export BASE_PATH=/ai-daily SITE_URL=https://example-user.github.io
npm run build && npm run preview
```

把 `/ai-daily` 换成你的仓库名，`example-user` 换成你的 GitHub 用户名；`npm run preview` 检查资源路径是否带 `/ai-daily/` 前缀。

### 用户站 / 自定义域名

- **用户站**（仓库名为 `<owner>.github.io`）：把 `pages.yml`（以及 `fetch.yml` 门禁构建步骤）里的 `BASE_PATH` 改成 `/`，`SITE_URL` 设为 `https://<owner>.github.io`。
- **自定义域名**：在仓库 **Settings → Pages** 填 Custom domain；workflow 里 `SITE_URL` 改为 `https://<你的域名>`、`BASE_PATH` 改为 `/`。若仓库原本没有自定义域名，需先到域名服务商添加 DNS 记录：子域名（如 `ai.example.com`）用 CNAME 指向 `<owner>.github.io`；裸域（如 `example.com`）用 A 记录指向 GitHub Pages 的 `185.199.108.153` / `185.199.109.153` / `185.199.110.153` / `185.199.111.153`，等 Pages 校验通过后再勾选 Enforce HTTPS。

## 已知限制

- **第三方镜像/非官方端点可能失效**：机器之心走知乎第三方镜像 `rss.lilydjwg.me`，Cool Papers（`papers.cool`）与 arXiv Atom API 均依赖第三方服务，可能随时变更或限流；失败时该源会标 `stale` / `fail`，不影响其他源（例如当前 12 个官方 YouTube 频道 `yt-*` 返回 HTTP 503、`import-ai` 返回 HTTP 403，均沿用上次内容）。
- **HTML 解析需维护**：GitHub Trending、Trendshift、HotRepo、AIBase、AI工具集等页面结构由上游决定，改版后需同步更新 `scripts/lib/sources.ts` 中的解析器。
- **JSON API 非正式契约**：Hacker News（Algolia）、HelloGitHub、HF Daily Papers、alphaXiv、AIHOT 等接口字段变化时需更新对应 adapter。
- **公共 RSSHub 403**：`rsshub.app` 对 Actions IP 常返回 403，依赖 RSSHub 的源需自建实例并配置 `RSSHUB_BASE_URL`。
- **原始热度不可跨源比较**：只用于 `heatScore` 源内排名与 `heatLabel` 展示；累计型指标（`heatMode: cumulative`）只展示原始文案，不参与 `heatScore` 与跨源热榜。
- **本地偏好不跨设备**：主题、隐藏源、已读状态、信息源筛选展开状态仅存于当前浏览器 `localStorage`；隐藏源与已读只立即过滤「全站热门」榜与分组页列表，聚焦榜、静态卡片与日报不受影响。
- **静态快照不随信息源筛选变化**：聚焦榜、分组卡片、首页日报卡与日报页在构建期生成；日报页条目时间/来源回填依赖构建期的 `data/latest.json`。
- **数据新鲜度取决于定时任务**：Actions 的 schedule 可能有延迟；需要立即更新时手动触发 `fetch` workflow。静态站抓取时间写死在构建产物里，浏览器侧超过 6 小时会看到「数据可能过期」提示（`FreshnessNotice`），右上角「刷新」按钮可检查是否有新版本（结果提示「暂无新版本」或「发现新版本」）；在过期提示条点「立即刷新」确认暂无新版本后，提示条约 5 秒后隐藏，到下一次定时抓取窗口（UTC 偶数小时 :07 后 5 分钟）再自动出现，仅当前页面会话有效（不写 localStorage，刷新页面恢复显示）；数据按定时任务抓取并重算当天日报（当天归档与日报被当日最新快照覆盖），历史日期以归档为准；站点文案只写「定时更新（可能延迟）」，不承诺固定间隔，页面始终显示实际抓取时间（见 DESIGN.md 禁用词口径）。
- **RSS 时间口径**：每日摘要 `/rss.xml` 每期 `pubDate` 取东八区当天 00:00（不是实际抓取或发布时间）；分组 RSS `/group/<id>/rss.xml` 的条目 `pubDate` 取 `publishedAt`，缺失或非法回退 `generatedAt`。
- **聚焦榜的已知边界**：标题尾部的系列名（如 `…: Office Hours`）不剥离，同系列活动不同场次可能合并；极短标题（任一侧总 token < 3）不参与标题聚类；尾部出版方后缀仅在聚类分词前按白名单剥离（不改展示标题）。
- **AI 概要与逐条概要取决于仓库 Secrets**：未配置 `ENABLE_AI_SUMMARY` / `LLM_*` 时，CI 生成的日报不含 `## 今日概要` 与逐条 AI 概要，站点回退为确定性整理的总览；本机 `.env` 配好后手动 `npm run daily` 才会生成并回写 `data/`（`.env` 不入库，CI 不读取）。
- **未启用的源**：`sources.yaml` 中 `enabled: false` 的 6 个源（`newsminimalist`、`semantic-scholar`、`the-batch`、`x-openai`、`weibo-moonshot`、`bili-moonshot`）未接入抓取，开启条件见 [docs/CONFIG.md](docs/CONFIG.md#当前源状态以-sourcesyaml-为准)。
- **搜索索引随构建期数据静态生成**：`/search-index.json` 只包含构建时 `data/latest.json` 的精简字段（摘要截到 200 字），不是全文检索、不做关键词高亮；禁用 JavaScript 时只能看 `<noscript>` 兜底的前 10 条热门与导航链接。
- **SEO 依赖 `SITE_URL`**：本地默认构建不配置 `SITE_URL` 时 `canonical` / `og:url` / `og:image` / JSON-LD 整体跳过（避免输出 localhost），`/rss.xml`、分组 RSS 与 `/sitemap.xml` 退回站内相对路径；`robots.txt` / `sitemap.xml` 需在搜索引擎后台手动提交。
- **工作流改动需推送到 `main` 后生效**：`pages.yml` 的 `workflow_run` 触发、部署后冒烟检查、`fetch.yml` 的告警 issue 与 `--summary` 步骤只在远端 `main` 上的新版本工作流运行时生效；本地无法验证 GitHub Actions 的实际触发与 issue 写入行为。
- **部署后冒烟检查只告警**：`pages.yml` 的冒烟步骤设置了 `continue-on-error: true`，只有首页非 200、`/meta.json` 非 200 或 `generatedAt` 不一致才判失败，canonical 缺失只 `warn`；即使失败也只输出 `::warning::` 并把该步骤标黄，不改变部署结论。

## 目录结构

```
ai-daily/
├─ .github/workflows/
│  ├─ fetch.yml            # 定时抓取（7 */2 * * *，尽力而为）→ 日报 → diagnose --summary → 门禁 → 提交 data/ 与 docs/daily/；失败告警 issue
│  └─ pages.yml            # push main / workflow_dispatch / fetch 成功后 workflow_run 构建部署 Pages + 冒烟检查
├─ scripts/
│  ├─ fetch-all.ts         # 抓取编排：并发抓取 → 源内过滤 → 规范化/去重 → per-source cap → heatScore → 失败回填 → 写 data/
│  ├─ generate-daily.ts    # 读 latest.json → 可选 AI 概要（逐条 + 今日概要，回写数据）→ 生成每日 Markdown
│  ├─ diagnose.mjs         # 数据健康诊断；--summary 输出 Markdown 摘要，导出 buildMarkdownSummary
│  └─ lib/                 # config / sources（各源 adapter）/ http / filter / url / dedupe / heat / date / text / env / ai-cache / ai-summary / types
├─ src/
│  ├─ pages/               # index（聚焦首页）/ 404 / about / sources（来源状态）/ meta.json / search / search-index.json / rss.xml / sitemap.xml / robots.txt / group/[group]（页面 + rss.xml.ts）/ daily/{index,[date]}
│  ├─ components/          # layout / search / overview / focus / feed / daily / charts/HeatChart（纯 CSS）/ theme / ui
│  ├─ lib/                 # data / groups / daily-document / daily-docs / daily-overview / daily-summary / daily-description / format / prefs / refresh / refresh-schedule
│  │                       # seo / xml / rss / sitemap / group-rss / site / search / archive-files / weekly-board / weekly-archives
│  │                       # top-board-payload / url-core / url（URL 归一共享内核）
│  │                       # focus（桶文件）+ focus-types / focus-url / focus-tokens / focus-cluster / focus-score / focus-board / focus-archives
│  └─ styles/global.css    # 深/浅色 token 与 utility（panel / kicker / .num / .skip-link 等）
├─ public/                 # favicon.svg、og-image.png（1200×630）
├─ data/                   # 自动生成：latest.json、YYYY-MM-DD.json 归档、ai-cache.json
├─ docs/                   # contract.md、CONFIG.md、OPERATIONS.md、TESTING.md、CHANGELOG.md；daily/ 自动生成每日 Markdown
├─ tests/                  # 22 个 *.test.ts（node:test），清单见 docs/TESTING.md
├─ sources.yaml            # 信息源、过滤预设与每日摘要配置
├─ DESIGN.md               # 前端设计规范
├─ .env.example            # 本地环境变量示例
├─ astro.config.mjs        # BASE_PATH / SITE_URL 注入；日报 Markdown 白名单净化与 rehype 插件
└─ package.json
```

## License

见 [LICENSE](LICENSE)。
