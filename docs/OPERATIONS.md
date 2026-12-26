# 运维与排障

本文覆盖 GitHub Actions 工作流（触发、权限、并发、提交逻辑）、数据健康诊断、站点刷新检查与排障记录。配置项（源、Secrets、环境变量）见 [CONFIG.md](CONFIG.md)；数据口径见 [contract.md](contract.md)。

## 工作流总览

| 工作流 | 文件 | 触发 | 权限 | 并发 | 超时 |
|---|---|---|---|---|---|
| `fetch` | `.github/workflows/fetch.yml` | `schedule: 7 */2 * * *`（每 2 小时触发、错开整点；尽力而为，可能延迟或跳过）、`workflow_dispatch` | `contents: write`、`issues: write` | `group: fetch-data`，`cancel-in-progress: false`（串行、不取消进行中任务；保留默认 `queue: single`：已有 pending 时新触发替换旧 pending，合并为一次更新） | 15 分钟 |
| `pages` | `.github/workflows/pages.yml` | `push` 到 `main`、`workflow_dispatch`、`workflow_run`（`fetch` 完成且 `conclusion == 'success'`，限 `main`） | `contents: read`、`pages: write`、`id-token: write` | `group: pages`，`cancel-in-progress: false` | build 15 分钟 / deploy 10 分钟 |

> `fetch` 使用默认 `GITHUB_TOKEN` 推送时**不会触发 `push` 事件**，因此 `pages.yml` 通过 `workflow_run` 在 `fetch` 成功后触发部署；该改动推送到 `main` 后才生效。

## fetch.yml 详解

步骤顺序：

1. `Checkout`（`fetch-depth: 0`，`git pull --rebase` 需要完整历史）→ `Setup Node 20` → `npm ci`。
2. `Fetch sources`：`npm run fetch`，注入 `RSSHUB_BASE_URL`、`S2_API_KEY`。全源失败时 fetch 非零退出且不写盘，后续步骤不再执行（不会提交坏数据）。抓取请求默认使用可识别 UA `ai-daily-fetcher/1.0 (+https://github.com/dubuqiangu/ai-daily)`；`fetch.yml` 当前未注入 `FETCH_USER_AGENT`，个别源拦截默认 UA 时需在 `Fetch sources` 步骤的 `env` 中自行添加（见 [CONFIG.md](CONFIG.md#环境变量env)）。
3. `Generate daily digest`：`npm run daily`，注入 `ENABLE_AI_SUMMARY`（未配置默认 `'0'`）、`LLM_BASE_URL`、`LLM_API_KEY`（回退 `secrets.FURRYVG_NIM_API_KEY`）、`LLM_MODEL`；`continue-on-error: true`——AI 概要失败（缺 key、超时、解析失败）只把步骤标黄，不阻断已抓数据的提交。
4. `Diagnose data`：`node scripts/diagnose.mjs --summary`，摘要追加写入 job summary（exit 0，非硬门禁）。
5. 门禁（用本轮新数据）：`npm run typecheck` → `npm run test` → `npm run build`（`BASE_PATH=/${{ github.event.repository.name }}`、`SITE_URL=https://${{ github.repository_owner }}.github.io`）；任一失败则不提交，保证仓库数据与前端始终可构建。
6. `Commit and push data`（`if: success()`）：
   - 工作区无变更 → 跳过提交；
   - `git pull --rebase --autostash origin "${GITHUB_REF_NAME}"` 先 rebase 到远端最新；
   - 只 `git add data docs/daily`，暂存区为空则跳过；
   - 提交信息 `chore(data): update feed <UTC 时间>`，推送到当前分支（`HEAD:${GITHUB_REF_NAME}`）。
7. `Report failure issue`（`if: failure()`，`continue-on-error: true`）：在仓库创建或评论固定标题 `[ops] 定时抓取失败` 的 issue（已有 open 则追加评论，不重复建），正文含运行链接、触发事件、commit、失败时间（UTC）。
8. `Close failure issue on success`（`if: success()`，`continue-on-error: true`）：若存在 open 的 `[ops] 定时抓取失败` issue，评论本次恢复链接并关闭。两个 issue 步骤都 `continue-on-error`，不影响原始成功/失败状态。

## 抓取重试与可识别 UA

抓取统一走 `scripts/lib/http.ts`（`fetchText` / `fetchTextWithRetry` / `fetchJson`）：

- **可识别 UA**：默认 `ai-daily-fetcher/1.0 (+https://github.com/dubuqiangu/ai-daily)`，不再伪装浏览器 UA；优先级为显式 `options.userAgent` > 环境变量 `FETCH_USER_AGENT`（trim 非空）> 默认。便于源站识别与放行；个别源拦截默认 UA 时用 `FETCH_USER_AGENT` 覆盖，无需改代码。
- **重试次数**：默认 `DEFAULT_ATTEMPTS = 3`（含首次请求）。
- **可重试范围**：仅 HTTP `408` / `429` / `5xx` 与网络错误 / 超时重试；其余 4xx（含 403 / 404）**不重试**，直接判该源失败（`stale` / `error`）。
- **等待策略**：响应带合法 `Retry-After`（秒数 / 小数秒 / HTTP-date）时优先遵守，过去日期视为 0；否则按 `RETRY_BASE_DELAY_MS * attempt + Math.random() * RETRY_JITTER_MS`（800ms × 第几次 + 0–1200ms 抖动）线性退避。所有等待时间上限 `MAX_RETRY_AFTER_MS = 10_000`（10 秒）。
- **可观测**：`HttpError` 带 `status` / `url` / `retryAfterMs`；重试耗尽后的错误文本仍形如 `HTTP 503 for https://...`，写入 `latest.json` 的 `sources[].error` 并显示在 `/sources/`。
- 纯函数 `parseRetryAfterMs`、`isRetryableStatus`、`computeRetryDelayMs`、`resolveUserAgent` 由 `tests/http.test.ts` 覆盖。

## 定时触发为什么不准时

- **GitHub Actions 的 `schedule` 是尽力而为语义**：高负载时任务会被延迟，负载足够高时部分排队任务会被直接丢弃；官方文档建议把 cron 错开整点（本仓库已改为 `7 */2 * * *`，即每小时第 7 分钟触发）。
- **本仓库实测**：使用 `0 */2 * * *` 期间每天实际只跑约 4 次，间隔 4–8 小时；延迟发生在任务创建之前，与 runner 排队、`concurrency` 无关（所以改并发策略不能解决）。
- **缓解手段**：cron 错开整点（降低碰撞概率）；保留 `workflow_dispatch`，需要立即更新时手动触发：`gh workflow run fetch.yml`（或在 Actions 页面点 **Run workflow**）；站点文案不再承诺固定间隔，只展示实际抓取时间（`data/latest.json` 的 `generatedAt`，见 [contract.md](contract.md)）。
- **可选进阶（默认未启用）**：用外部调度（如 Cloudflare Worker Cron 或 cron-job.org）定时调 `workflow_dispatch` API；需要 fine-grained PAT（Actions: Read and write）并自行保管，不写进仓库。
- **注意**：公开仓库 60 天无活动会被 GitHub 静默禁用 `schedule`；`fetch.yml` 的失败告警 issue 仍可帮助发现（schedule 被禁用本身不会触发失败告警，需定期看 Actions 页）。
- 参考来源：[Events that trigger workflows · schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)、[Workflow syntax · `on.schedule`](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#on-schedule)、[Workflow syntax · `concurrency`](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#concurrency)。

## pages.yml 详解

`build` job：

1. `Checkout` → `Setup Node 20` → `npm ci`。
2. `Check data freshness`：按 `data/latest.json` 的 `generatedAt` 判断，超过 12 小时输出 `::warning::`，`generatedAt` 缺失/非法也只告警，不失败。
3. `Build site`：`npm run build`，注入 `BASE_PATH=/${{ github.event.repository.name }}` 与 `SITE_URL=https://${{ github.repository_owner }}.github.io`。
4. `Export generatedAt`：把本次构建读取的 `data/latest.json` 的 `generatedAt` 导出为 job output，供冒烟检查断言。
5. `Configure Pages` → 上传 `dist/` 作为 Pages artifact。

`deploy` job（`needs: build`，`environment: github-pages`）：

1. `Deploy to GitHub Pages`（`actions/deploy-pages@v4`）。
2. **部署后冒烟检查**（`continue-on-error: true`，`timeout-minutes: 5`，**只告警、不改部署结论**）：
   - 请求带 `?smoke=<run_id>` 绕开 Pages CDN 缓存，`curl --retry 6 --retry-delay 10`；
   - **首页**：HTTP 非 200 → `warn` 并标记失败；HTTP 200 但未找到 `<link rel="canonical"` → **只 `warn`**（不判失败）；
   - **`/meta.json`**：HTTP 非 200 → `warn` 并标记失败；`generatedAt` 与本次构建导出的值不一致 → `warn` 并标记失败；构建产物缺少 expected 值 → **只 `warn`**（不判失败）；
   - 可选产物 `sitemap.xml` / `rss.xml`：非 200 只 `warn`，不视为失败；
   - 若有失败项，最后输出 `::warning::部署已成功，仅冒烟检查未通过…` 并 `exit 1`，步骤被标黄但部署结论仍是成功。

## 数据健康诊断

`scripts/diagnose.mjs`：

```powershell
npm run diagnose            # 普通模式：问题以 WARN: 打印，退出码 0
npm run diagnose:strict     # 等价 node scripts/diagnose.mjs --strict：存在告警时退出码 1（CI 门禁用）
node scripts/diagnose.mjs --summary   # 额外输出 GFM 健康摘要：有 GITHUB_STEP_SUMMARY 时追加写入，否则打印 stdout
```

- 退出码规则：普通模式始终 0（`data/latest.json` 缺失或 JSON 解析失败除外，始终 1）；`--strict` 有告警时为 1。Windows 下 `npm run diagnose -- --strict` 在部分 npm 版本会被当成 npm 自身参数而报错，请用 `npm run diagnose:strict`。
- `--summary` 的摘要由导出的纯函数 `buildMarkdownSummary` 生成（测试可直接 import），主流程有 `resolve(process.argv[1]) === fileURLToPath(import.meta.url)` 守卫，import 不会触发运行。
- 「每日 MD 是否存在」按**数据抓取时间对应的 Asia/Shanghai 日期**（`latest.json` 的 `generatedAt`）判断：若 `data` 更新后还没跑 `npm run daily`，会报一条对应日期 MD 缺失的 WARN。
- 输出内容：总条目、源数量与状态（ok / stale / fail）、源 `itemCount` 合计（归属贡献数，可大于条目数）、无 URL 与非 http(s) URL 计数、`heat` 为 null 计数、数据日期对应的每日 MD 是否存在、逐源明细（`itemCount` / `contributed` / `primary` / `withHeat` / `withHeatScore` 等）、group stats、各 host 分布 top 15、源域名直链统计（RSS 发布方链向自家域名属正常，只有聚合站 Techmeme/AIHOT/Trendshift 自链才报 WARN）、摘要来源与跨源合并条目统计；加 `--summary` 额外输出「## ai-daily 数据健康摘要」Markdown（源状态表 / 分组表 / 告警；表格单元格转义 `|` 与换行，error 截断 120 字），写入 `GITHUB_STEP_SUMMARY` 或 stdout。
- **当前实测（2026-12-26 数据）**：45 个源正常、13 个源沿用上次、0 个失败。其中 12 个官方 YouTube 频道（`yt-openai`、`yt-deepmind`、`yt-microsoft-research`、`yt-huggingface`、`yt-mistral`、`yt-cohere`、`yt-runway`、`yt-elevenlabs`、`yt-databricks`、`yt-figure`、`yt-suno`、`yt-qwen`）抓取返回 HTTP 503，`import-ai` 抓取返回 HTTP 403；这些源在 `data/latest.json` 中 `ok:false`、`stale:true` 并带 `error`（如 `HTTP 403 for https://importai.substack.com/feed`），条目沿用上一轮。因此 `npm run diagnose:strict` 预期退出 1（有 WARN），普通 `npm run diagnose` 退出 0。`fetch.yml` 的 `Diagnose data` 步骤用的是非 strict 模式（exit 0），不会因此失败。

## 刷新与数据更新

站点是纯静态产物，访问时无法在服务端重新抓取。前端提供「检查新版本 + 重新加载当前页」的刷新能力，真正更新数据仍靠 GitHub Actions 或本地脚本。

- **构建期元信息端点**：`src/pages/meta.json.ts` 生成静态 `/meta.json`，只返回 `{ generatedAt, itemCount, sourceCount }`（无凭据、无完整条目数据），响应头带 `Cache-Control: no-store`。
- **头部「刷新」按钮**（`src/components/layout/RefreshButton.tsx`，React island，位于 Header 右侧、靠近抓取时间与主题切换）：桌面显示「刷新」文字，移动端收成图标（`aria-label="刷新数据"`）。点击后由 `src/lib/refresh.ts` 的状态机带时间戳和 `cache: "no-store"` 拉取 `meta.json`，与页面内 `generatedAt` 比对：
  - 相同 → 提示「暂无新版本」（顶栏与日报卡 3 秒后回落；过期提示条内先显示约 5 秒，随后整条隐藏并在下一次定时抓取窗口重新出现）；请求失败 → 明确显示失败原因（如「站点返回 503」「网络不可用」「返回内容格式异常」）并变为「重试」；
  - 更晚 → 提示「发现新版本，正在刷新…」，带缓存破坏参数 `?r=时间戳` 重新加载当前页（保留其他查询参数与 hash）；主题、隐藏源、已读等偏好存在 `localStorage`，不受影响；
  - 检查中 / 刷新中按钮禁用并带 `aria-busy`，避免重复点击；SSR 初始态固定为 `idle`，不会出现 hydration 警告。
- **过期提示联动**：`FreshnessNotice`（抓取超过 6 小时）除提示外提供「立即刷新」按钮（运行中带 `aria-busy`），检查结果（暂无新版本 / 失败原因 / 正在刷新）显示在同一提示条内，失败可重试；提示条内检查结果为「站点暂无新版本（最近一次抓取为 …），定时任务可能延迟，稍后再试」时先显示约 5 秒，随后整条提示隐藏（不写 localStorage，刷新页面会重新显示），到下一次定时抓取窗口（cron `7 */2 * * *` 对应 UTC 偶数小时 `:07` 后 5 分钟，由 `src/lib/refresh-schedule.ts` 的 `nextRefreshWindowAt` 估算）自动重新出现；失败与「发现新版本」行为不变。提示条位于 sticky 顶栏之外、随页面滚动滚走，不长期占用视口顶部。
- **页面重新可见时静默检查**：`RefreshButton` 监听 `visibilitychange`，页面重新可见且距上次检查超过 5 分钟时静默拉取 `meta.json`；有新版本只在页面右下角弹出非侵入提示「发现新版本 / 点击刷新 / 关闭」，不强制自动刷新；静默检查失败不打扰阅读。日报页总览卡内的刷新按钮复用同一 hook 但关闭可见性监听（`watchVisibility: false`），不重复请求。
- **真正更新数据**：`fetch.yml` 定时（cron `7 */2 * * *`，尽力而为）抓取并支持手动 `workflow_dispatch`；提交 `data/` 与 `docs/daily/` 后由 `pages.yml` 重新构建部署（`fetch` 成功完成也会通过 `workflow_run` 触发一次部署），刷新按钮才能看到新的 `generatedAt`。本地更新可跑 `npm run refresh`（先 `npm run fetch` 再 `npm run daily`），再 `npm run build`。
- **更新频率与归档口径**：数据按定时任务抓取并重算当天日报（当天归档 `data/YYYY-MM-DD.json` 与 `docs/daily/<date>.md` 被当日最新快照覆盖），历史日期以归档为准；站点文案只写「定时更新（可能延迟）」，不承诺固定间隔，页面始终显示实际抓取时间（禁用词口径见 [DESIGN.md](../DESIGN.md#首屏定位srcpagesindexastrolayoutastrorssxmlts)）。

## 发布后检查（来源状态、分组 RSS 与 sitemap）

站点是纯静态产物；发布后（或本地 `npm run build && npm run preview` 后）可按下面几项快速核对：

- **`/sources/` 来源状态页**：打开 `/sources/`，顶部概览应与 `data/latest.json` 的 `sources` 计数一致（启用来源 / 正常 / 沿用上次 / 失败 / 当前条目）；6 个分组锚点 `#github` … `#cn` 可跳到对应分组节；每个来源行有状态徽标（正常 / 沿用上次 / 失败）、官网外链、条目数（沿用标「沿用 M 条」，抓取数与保留数不同标「抓取 N → 保留 M 条」）、累计型源标「累计型指标 · 不计分」、失败源显示错误首行；页尾链接到 `/about/#about-sources`、`/about/`、`/`。入口：页脚「来源状态」、失败来源卡「查看全部来源状态 →」、`/about/#about-sources`、分组页头部「来源状态」。
- **分组 RSS**：6 个地址 `/group/<id>/rss.xml`（`github` / `ai-news` / `official` / `papers` / `newsletter` / `cn`）应返回 `application/rss+xml; charset=utf-8`；频道 `title` 为 `AI 日报 · <分组 label>`、`description` 为分组描述 +「；由 GitHub Actions 定时抓取（可能延迟）」、`lastBuildDate` 为 `generatedAt`（UTC）、`atom:link rel="self"` 指向本组 `rss.xml`；条目最多 30 条，按 `heatScore` 降序 → `publishedAt` 降序 → `id` 排序，`description` 为「来源：<label>。」+ 摘要（截 300 字），`pubDate` 取 `publishedAt`、缺失或非法回退 `generatedAt`；分组无条目时仍为合法空频道。分组页 `<head>` 同时有总 RSS 与本组 RSS 的 `<link rel="alternate" type="application/rss+xml">`。
- **sitemap**：`/sitemap.xml` 当前共 18 个地址（首页 1 + 6 个分组 + `/daily/` 1 + 8 期日报 + `/sources/` 1 + `/about/` 1），随日报期数增长；`/sources/` 带 `lastmod`（= `feed.generatedAt` 的东八区日期），`/about/` 不带 `lastmod`；不含 `/search/` 与 `404`。
- **SEO head**：非 `noindex` 页输出 `<meta name="robots" content="max-image-preview:large">`；`/search/` 与 404 保持 `noindex`；首页与分组页 JSON-LD 含 `CollectionPage`（`mainEntity` 为最多前 10 条合法 http(s) 条目的 `ItemList`，无合法条目时省略 `mainEntity`，`isPartOf` 指回 `WebSite`）。
- **本地构建时注意**：不配置 `SITE_URL` 时，`/rss.xml`、分组 RSS 与 `/sitemap.xml` 退回带 `BASE_PATH` 的站内相对路径，JSON-LD / canonical 整体跳过；带 `BASE_PATH=/ai-daily` 与 `SITE_URL` 构建时以上地址应带前缀且为绝对地址。

## 手动触发与本地验证

- 手动触发抓取：仓库 **Actions → fetch → Run workflow**（`main` 分支）。
- 手动触发部署：**Actions → pages → Run workflow**。
- 本地验证子路径构建：见 README「本地验证子路径构建」（PowerShell 与 bash 两套写法）。
- 本地抓取/日报：`npm run fetch`、`npm run daily`、`npm run refresh`；提交前门禁与 `fetch.yml` 一致：`npm run typecheck`、`npm run test`、`npm run build`。

## 排障记录

### 条目标题偶发在当前页打开（Tampermonkey 用户脚本）

- 现象：用户在「官方动态」（时称「厂商官方」）偶发遇到条目标题在当前页打开。
- 核查：站点构建产物复核（685 个站内页面链接全部带 `_blank`、76 个页内锚点未误加、2318 个外链 `target/rel` 完整）与无头点击均证明站点输出正确。
- 根因：用户浏览器 Tampermonkey 脚本「网页加速器」（instant.page 分支，uid `51fe3af3`）开启「加速链接在当前页打开」（`enable_target_self: true`）时，在 `mouseover` 65ms 后对任意链接执行 `linkElement.target = '_self'`，导致悬停后点击偶发同页打开。
- 解决：在 Tampermonkey 中取消勾选该选项或对该站禁用脚本（站点侧无法阻止用户脚本改写 DOM 属性）。站点规则见 [DESIGN.md](../DESIGN.md)「站内链接新标签页规范」。

### 某源抓取失败（HTTP 403 / 503 等）

- 先看 `/sources/` 来源状态页或 `data/latest.json` 的 `sources[]`：失败源为 `ok:false`，`stale:true` 表示沿用上一轮条目（`itemCount` 为沿用条数、`fetchedCount` 为 0），`error` 是错误首行（`/sources/` 只展示首行，完整文本在 `latest.json`）。`/sources/` 顶部概览直接给出正常 / 沿用上次 / 失败计数。
- **HTTP 503**：属可重试状态，`fetchTextWithRetry` 已自动重试 3 次（含 `Retry-After` 与退避，上限 10 秒/次）；仍失败多为上游临时不可用或限流，通常下一轮自动恢复。2026-12-26 数据中 12 个官方 YouTube 频道（`yt-*`）即属此类，沿用上次内容并标 `stale`。
- **HTTP 403 / 404**：属不可重试的 4xx，直接判该源失败并沿用上次，不浪费时间重试。若确认是源站拦截默认 UA（`ai-daily-fetcher/1.0`），本地在 `.env` 或环境变量设 `FETCH_USER_AGENT` 覆盖；云端在 `fetch.yml` 的 `Fetch sources` 步骤 `env` 中加入 `FETCH_USER_AGENT` 后重跑。
- **长期失败**：换镜像端点、调整源配置，或暂时把该源 `enabled: false`（改 `sources.yaml` 后跑 `npm run test` 与 `npm run build` 确认）。
- **2026-12-26 实例**：`import-ai`（`https://importai.substack.com/feed`）返回 HTTP 403，`fetch-all.ts` 按部分源失败处理：沿用上一轮该源条目并标 `ok:false, stale:true, error`，不中断其他源；上游恢复后下一轮抓取自动回到 `ok:true`。
- 影响：存在 `stale` / `fail` 源时 `diagnose:strict` 退出 1（预期）；`/sources/` 页面与失败来源卡仍可看到该源状态与沿用条目。

### 公共 RSSHub 403

- `rsshub.app` 对 GitHub Actions 出口 IP 常返回 403（Cloudflare）。需要 `type: rsshub` 的源时自建实例并配置 `RSSHUB_BASE_URL`（见 [CONFIG.md](CONFIG.md#自建-rsshub可选)）。

### 部署后冒烟检查告警

- 冒烟步骤 `continue-on-error` 只告警、不改部署结论；若看到「首页 HTTP 非 200」「meta.json generatedAt 与本次构建不一致」等告警，先确认 Pages CDN 缓存（`?smoke=<run_id>` 已绕缓存，仍失败多为产物问题或部署传播延迟），再查运行日志；「首页未找到 `<link rel="canonical"`」只说明 `SITE_URL` 未注入或 SEO 产物未上线，不判失败。
- 构建前 `data is Xh old` 告警表示 `data/latest.json` 超过 12 小时未更新，检查 `fetch` workflow 是否在跑。Actions schedule 延迟/丢弃是常见原因，可在 Actions 页手动 Run workflow 补跑（详见上文「定时触发为什么不准时」）。

### 工作流相关注意

- `pages.yml` 的 `workflow_run` 触发、部署后冒烟检查、`fetch.yml` 的告警 issue 与 `--summary` 步骤只在远端 `main` 上的新版本工作流运行时生效；本地无法验证 GitHub Actions 的实际触发与 issue 写入行为。
- fork 仓库的 `schedule` 可能默认关闭；需在 Actions 页启用 `fetch` 的定时任务（见 README「路径 B：fork 已有仓库」）。
