---
version: 1.0
name: ai-daily-design
base: linear.app DESIGN.md (VoltAgent/awesome-design-md, MIT)
description: "ai-daily 的前端设计规范：以 Linear DESIGN.md 的深黑画布、四层表面阶梯、发丝边框与紧凑精确排版为基底，把原版薰衣草紫单一强调色替换为 ai-daily 的翠绿「热度」色（#3ecf8e / 浅色 #157a54），并补充适配本站的浅色模式。深色优先，无渐变、无投影卡片、无花哨装饰，数据（信息流、日报、图表）本身就是主角。"

colors:
  # ---- dark（默认）----
  canvas: "#010102"
  surface-1: "#0f1011"
  surface-2: "#141516"
  surface-3: "#18191a"
  surface-4: "#191a1b"
  hairline: "#23252a"
  hairline-strong: "#34343a"
  hairline-tertiary: "#3e3e44"
  ink: "#f7f8f8"
  ink-secondary: "#d0d6e0"
  ink-subtle: "#8a8f98"
  ink-tertiary: "#62666d"
  accent: "#3ecf8e"
  accent-hover: "#5ee0a8"
  accent-pressed: "#24b47e"
  on-accent: "#04140d"
  # ---- light（补充，对应 Linear inverse 阶梯）----
  light-canvas: "#ffffff"
  light-surface-1: "#f6f7f8"
  light-surface-2: "#eef0f2"
  light-surface-3: "#e6e8eb"
  light-surface-4: "#dfe2e6"
  light-hairline: "#e4e6ea"
  light-hairline-strong: "#cdd1d6"
  light-hairline-tertiary: "#b6bbc2"
  light-ink: "#0a0b0d"
  light-ink-secondary: "#2a2d33"
  light-ink-subtle: "#5c616a"
  light-ink-tertiary: "#6f757f"
  light-accent: "#157a54"
  light-accent-hover: "#126e4b"   # 浅底上 hover 往深走（#1c9468 仅 3.57:1，不达 AA）
  light-accent-pressed: "#0f5e40"
  light-on-accent: "#ffffff"
  # ---- 语义色（仅状态，不用于装饰）----
  semantic-warning: "#f5a623"
  semantic-warning-light: "#9a4708"   # 在 warning/15 小标上过 AA（#b45309 仅 3.82:1）
  semantic-danger: "#ff5c5c"
  semantic-danger-light: "#dc2626"

typography:
  display:
    fontFamily: "Inter Variable, Noto Sans SC, PingFang SC, Microsoft YaHei, sans-serif"
    note: "取消衬线展示字体（Noto Serif SC）；全站单一无衬线声部，Display 与正文同族，仅靠字重/字号/负字距区分"
  display-xl:
    fontSize: 48px
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: -1.6px
  display-md:
    fontSize: 32px
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: -0.8px
  headline:
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.5px
  card-title:
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.3px
  section-title:
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.2px
  subhead:
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: -0.1px
  body:
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: -0.05px
  body-sm:
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  caption:
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0
  button:
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: 0
  eyebrow:
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: 0.4px
  mono:
    fontFamily: "ui-monospace, SF Mono, JetBrains Mono, Menlo, Consolas, monospace"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0

rounded:
  xs: 4px      # 状态徽章、标签、小 chip
  sm: 6px      # 内联标签、组内小按钮
  md: 8px      # 所有按钮、输入框、分段控件、筛选 chip
  lg: 12px     # 卡片 / 面板 / 列表容器
  xl: 16px     # 浮层 / 弹层 / 特殊面板
  pill: 9999px # 仅状态 pill、筛选胶囊

spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
  section: 64px

components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: 8px 14px
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-primary-pressed:
    backgroundColor: "{colors.accent-pressed}"
  button-secondary:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    border: "1px {colors.hairline}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: 8px 14px
  button-tertiary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: 8px 14px
  panel:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    border: "1px {colors.hairline}"
    rounded: "{rounded.lg}"
    padding: 16px
  panel-elevated:
    backgroundColor: "{colors.surface-2}"
    border: "1px {colors.hairline-strong}"
    rounded: "{rounded.lg}"
  list-row:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    divider: "1px {colors.hairline}"
    padding: 12px 16px
  text-input:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    border: "1px {colors.hairline}"
    rounded: "{rounded.md}"
    padding: 8px 12px
  status-badge:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: 2px 8px
  heat-badge:
    backgroundColor: "{colors.accent} / 12%"
    textColor: "{colors.accent}"
    typography: "{typography.caption}"
    rounded: "{rounded.xs}"
    padding: 2px 6px
  top-nav:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    borderBottom: "1px {colors.hairline}"
    height: 56px
  footer:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink-subtle}"
    typography: "{typography.caption}"
---

# ai-daily 设计规范（Linear 基底 + 翠绿强调色）

> 来源：本规范改编自 [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) 的 `linear.app/DESIGN.md`（MIT）。
> 改编点：① 唯一强调色由 Linear 薰衣草紫 `#5e6ad2` 换为 ai-daily 的翠绿「热度」色（深色 `#3ecf8e` / 浅色 `#157a54`）；② 补充浅色模式（Linear 原版只有深色）；③ 把营销站的超大展示字号收敛为资讯面板的字号阶梯；④ 产品截图主角替换为本站真实的数据界面（信息流 / 日报 / 来源图表）。

## Overview

ai-daily 的深色画布是近纯黑 `#010102`（带极淡蓝调），其上用四层表面阶梯（`surface-1` → `surface-4`）承载卡片、列表、面板与浮层，用发丝边框（`hairline`）分隔结构。正文与标题是浅灰墨色 `#f7f8f8`，次级信息用四级墨色阶梯。

唯一彩色强调是**翠绿热度色** `#3ecf8e`：用于品牌标记、主按钮、焦点环、链接强调、热度数字/热度条与关键数据点——用量克制，绝不铺成大面积背景。警告/失败等语义色只在状态提示中出现（`stale`、抓取失败、沿用上次）。

排版是全站单一无衬线声部（Inter Variable + Noto Sans SC）：展示与正文同族，靠字重 500/600、字号与负字距拉开层级；等宽字只用于时间/ID/分数等 token 类小字。页面节奏由真实数据界面主导：信息流列表、日报正文、来源图表本身是主角，外壳越安静越好。

**Key Characteristics**

- 深色为默认画布 `#010102`，浅色为补充（见「浅色模式」节），两套都走同一表面阶梯逻辑。
- 四层表面阶梯 + 1px 发丝边框承担层级，**不使用投影卡片、氛围渐变、聚光光晕**（需移除 `body::before` 的径向渐晕）。
- 翠绿 `#3ecf8e` 是唯一强调色，使用范围：品牌标记、主 CTA、focus ring、链接/悬停强调、热度徽章/热度条、图表主色。
- 列表优先用「一个 `surface-1` 面板 + 行间发丝分隔」而不是每行一张独立卡片；避免整页 `card/60` 半透明叠层。
- 卡片圆角 12px（`rounded.lg`），按钮/输入框 8px（`rounded.md`），徽章 4px（`rounded.xs`），胶囊只给状态 pill 与筛选 chip。
- 顶部导航 56px 高、`canvas` 底色 + 底部发丝线；容器最大宽 1280px。
- 动效轻：仅颜色/透明度/位移过渡（150–200ms），不做弹跳、闪光、粒子。

## Colors

### Brand & Accent（翠绿，深色 / 浅色）
- **Accent**（`#3ecf8e` / `#157a54`）：品牌标记、主按钮填充、focus ring、链接强调、热度数字/热度条、图表主色。
- **Accent Hover**（`#5ee0a8` / `#126e4b`）：主按钮与链接悬停（浅色底上 hover 往深走，保证 AA）。
- **Accent Pressed**（`#24b47e` / `#0f5e40`）：按下态；浅色下 `--heat`（11–12px 热度徽章文字）也用 `#0f5e40`（`#157a54` 在 `accent/12` 底上仅 4.23:1）。
- **On Accent**（`#04140d` / `#ffffff`）：主按钮上的文字；浅色下改为白字。

### Surface（深色默认）
- **Canvas** `#010102`：页面底色（不要用 `#000000` 纯黑）。
- **Surface 1** `#0f1011`：默认卡片、列表面板、输入框、次级按钮。
- **Surface 2** `#141516`：悬停卡片、强调面板、状态徽章底。
- **Surface 3** `#18191a`：子导航、下拉、浮层。
- **Surface 4** `#191a1b`：最深层浮起表面（少用）。
- **Hairline** `#23252a`：卡片/分隔线/面板边框默认值。
- **Hairline Strong** `#34343a`：悬停/聚焦边框、强调面板边框。
- **Hairline Tertiary** `#3e3e44`：嵌套表面、分割槽。

### Text
- **Ink** `#f7f8f8`：标题、正文强调。
- **Ink Secondary** `#d0d6e0`：次级正文、摘要。
- **Ink Subtle** `#8a8f98`：元信息、时间、辅助说明、页脚。
- **Ink Tertiary** `#62666d`：禁用、脚注、占位。

### Semantic（仅状态）
- **Warning**（`#f5a623` / `#9a4708`）：数据过期、沿用上次、部分失败（浅色加深一档，在 `warning/15` 小标上过 AA）。
- **Danger**（`#ff5c5c` / `#dc2626`）：抓取失败、错误提示。
- **Success**：复用 Accent 翠绿（全部来源正常、已是最新）。
- 来源色点与图表辅助色：保留来源可辨识度，但收敛为低饱和辅助色（灰阶/低饱和蓝绿）；不得引入第二种高饱和强调色抢主色。

### 现有 CSS 变量映射（`src/styles/global.css`）
保持现有变量名不变（组件无需批量改名），值换成新规范：

| 变量 | 深色值 | 浅色值 | 说明 |
|---|---|---|---|
| `--background` | `#010102` | `#ffffff` | Canvas |
| `--foreground` | `#f7f8f8` | `#0a0b0d` | Ink |
| `--card` | `#0f1011` | `#f6f7f8` | Surface 1 |
| `--card-foreground` | `#f7f8f8` | `#0a0b0d` | Ink |
| `--popover` | `#18191a` | `#ffffff` | Surface 3 / 浮层 |
| `--muted` | `#141516` | `#eef0f2` | Surface 2 |
| `--muted-foreground` | `#8a8f98` | `#5c616a` | Ink Subtle |
| `--border` | `#23252a` | `#e4e6ea` | Hairline |
| `--input` | `#23252a` | `#e4e6ea` | Hairline |
| `--primary` | `#3ecf8e` | `#157a54` | Accent |
| `--primary-foreground` | `#04140d` | `#ffffff` | On Accent |
| `--heat` | `#3ecf8e` | `#0f5e40` | 热度文字/徽章（浅色加深一档过 AA） |
| `--ring` | `#3ecf8e` | `#157a54` | Focus |
| `--accent` / `--accent-hover` / `--accent-pressed` / `--on-accent`（新增） | `#3ecf8e` / `#5ee0a8` / `#24b47e` / `#04140d` | `#157a54` / `#126e4b` / `#0f5e40` / `#ffffff` | 强调色阶梯 |
| `--warning` / `--danger`（新增） | `#f5a623` / `#ff5c5c` | `#9a4708` / `#dc2626` | 语义状态 |
| `--surface-1..4`（新增） | `#0f1011` / `#141516` / `#18191a` / `#191a1b` | `#f6f7f8` / `#eef0f2` / `#e6e8eb` / `#dfe2e6` | 阶梯 |
| `--hairline` / `--hairline-strong` / `--hairline-tertiary`（新增） | `#23252a` / `#34343a` / `#3e3e44` | `#e4e6ea` / `#cdd1d6` / `#b6bbc2` | 边框阶梯 |
| `--ink-secondary` / `--ink-tertiary`（新增） | `#d0d6e0` / `#62666d` | `#2a2d33` / `#6f757f` | 文本阶梯 |
| `--radius` | `0.75rem`（12px） | 同 | 按 `rounded.*` 取用 |

## Typography

### Font Family
- **Sans（全站）**：`"Inter Variable", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`。
- **Mono（仅 token 小字）**：`ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace`。
- **移除**：`Noto Serif SC` 展示衬线（`--font-display` 统一指向 sans）；不再引入额外字体包。Inter 已装 `@fontsource-variable/inter`，Noto Sans SC 400/700 现有包保留。

### Hierarchy（适配资讯面板，非营销大标题）

| Token | Size | Weight | Line Height | Letter Spacing | Use |
|---|---|---|---|---|---|
| `display-xl` | 48px | 600 | 1.08 | -1.6px | 极少数空状态/专题大字（移动端降到 32px） |
| `display-md` | 32px | 600 | 1.15 | -0.8px | 页面主标题（如日报日期） |
| `headline` | 24px | 600 | 1.20 | -0.5px | 区块大标题 |
| `card-title` | 18px | 600 | 1.25 | -0.3px | 卡片/面板主标题 |
| `section-title` | 15px | 600 | 1.30 | -0.2px | 栏目标题、侧栏标题 |
| `subhead` | 16px | 400 | 1.50 | -0.1px | 导语、概览段落 |
| `body` | 14px | 400 | 1.55 | -0.05px | 默认正文、条目标题（可配合 `font-medium`） |
| `body-sm` | 13px | 400 | 1.50 | 0 | 摘要、说明文字 |
| `caption` | 12px | 400 | 1.40 | 0 | 时间、来源、计数 |
| `button` | 14px | 500 | 1.20 | 0 | 按钮标签 |
| `eyebrow` | 12px | 500 | 1.30 | 0.4px | 栏目眉题（可大写） |
| `mono` | 12px | 400 | 1.50 | 0 | 时间戳、id、分数等 tabular 小字 |

### Principles
- Display 用 500/600，不用 700+；中文正文 400，强调用 500/600 或颜色而非加粗到 700。
- 标题负字距：24px 以上开始明显收紧；12–14px 正文保持 0 附近。
- 数字统一 `font-variant-numeric: tabular-nums`（现有 `.num` utility），避免跳动。
- 眉题（eyebrow）用正字距 + 大写/小号，与负字距标题形成对比。
- 不靠下划线区分链接，用颜色 + 悬停变化 + `focus-visible` 环。

## Layout

### Spacing System
- 基准 4px：`4 / 8 / 12 / 16 / 24 / 32 / 48 / 64`。
- 面板内边距 16px（紧凑卡片 12px，主卡片 20–24px）；列表行内边距 12px 16px。
- 栅格与面板间距 16–24px；页面区块间距 32–48px。

### Grid & Container
- 主容器最大宽 1280px（`max-w-7xl`），左右 `px-4`（移动端 16px）。
- 桌面三栏：`224px` 侧栏 + `minmax(0,1fr)` 主列 + `300px` 右栏（≥1280px）；1024–1279px 两栏；<1024px 单列。
- 所有页面外层容器必须 `w-full`（`mx-auto w-full max-w-7xl`），防止 flex 列布局下 shrink-to-fit（见 Newsletter 修复）。
- 分组页列表：非虚拟列表按内容自然撑开；虚拟列表（Newsletter）主列宽度与其他分组一致，列表容器内部滚动。

### Whitespace Philosophy
深色画布本身就是留白。区块靠升到 `surface-1` 面板与发丝线区分，而不是靠彩色块或大间隔；面板内保证 8–12px 的呼吸，信息密集但不拥挤。

## Elevation & Depth

| Level | Treatment | Use |
|---|---|---|
| 0（平面） | 无边框无阴影 | 正文、标题、页脚、canvas 上的直接内容 |
| 1（surface-1 抬升） | `surface-1` 底 + 1px `hairline` 边框 | 默认卡片、列表面板、侧栏/右栏面板、输入框 |
| 2（surface-2 抬升） | `surface-2` 底 + 1px `hairline-strong` | 悬停卡片、强调面板、下拉项悬停 |
| 3（surface-3） | `surface-3` 底 | 浮层、弹出层、子导航 |
| 4（focus） | 2px accent 50% `ring` | 所有可交互元素的 `focus-visible` |

- **不使用投影卡片**（`shadow-sm/md/lg` 仅允许 Switch 滑块等极小控件或移除）。
- 可在抬升面板顶边加一条极淡的白色内高光（`inset 0 1px 0 rgba(255,255,255,0.04)`，浅色下改为深色 0.04）模拟“像素渲染”边缘；不强制。
- **移除** `body::before` 径向渐晕、卡片上的彩色渐晕与 `bg-card/60` 半透明叠层；需要层次就用实色阶梯。
- 保留极淡的选中态/热度条渐变（`from-heat/70 to-heat/10` 一类的单色渐隐可接受，不做多色渐变）。

## Shapes

| Token | Value | Use |
|---|---|---|
| `rounded.xs` | 4px | 状态徽章、热度徽章、内联标签 |
| `rounded.sm` | 6px | 组内小按钮、小 chip |
| `rounded.md` | 8px | 按钮、输入框、分段控件、分组筛选 chip、源开关 |
| `rounded.lg` | 12px | 卡片、列表面板、侧栏/右栏面板、日报卡片 |
| `rounded.xl` | 16px | 浮层/弹层、极少数大面板 |
| `rounded.pill` | 9999px | 状态 pill、筛选胶囊、进度条、开关轨道 |
| `rounded.full` | 9999px | 圆点、头像 |

## Components

### Buttons
- **primary**：Accent 填充 + On Accent 文字，`rounded.md`，`h-8 px-3`（紧凑 `h-7`），hover `accent-hover`，active `accent-pressed`。全站每屏主 CTA 不超过 1–2 个。
- **secondary**：`surface-1` 底 + `hairline` 边 + Ink 文字，hover 升到 `surface-2`。
- **ghost/tertiary**：透明底 + Ink/Ink Subtle，hover `surface-2`。
- **outline**：透明底 + `hairline-strong`，hover `surface-1`。
- 所有按钮：`focus-visible` 2px `ring/50`；禁用态 `opacity-50` 且必须有 `title`/说明原因。
- 不使用胶囊按钮（`rounded-full`）作为 CTA；胶囊只给筛选 chip 与状态 pill。

### Badges & Chips
- **status-badge**：`surface-2` 底 + Ink Secondary，`rounded.pill` 或 `xs`，12px。
- **heat-badge**：`accent/12` 底 + Accent 文字，`rounded.xs`，tabular 数字。
- **AI 徽章 / +N 源**：中性 surface + hairline，不抢主色；AI 可用 Accent 细边或小点标识。
- 分组筛选 chip（全站榜）：`rounded-md` 或 `rounded.pill`，选中 = `surface-3` 底 + Ink（或 Accent 文字），未选 = 透明 + Ink Subtle hover `surface-2`；不使用大面积实心主色填充。

### Inputs & Forms
- 输入框/搜索框：`surface-1` 底 + `hairline` 边，`rounded.md`，`8px 12px`；聚焦时边框 `hairline-strong` + 2px `accent/50` 焦点环。
- Switch：轨道 `h-[18px] w-8`，开 = Accent，关 = `hairline-strong`；滑块用 Ink 或 Canvas 对比色（无投影或极轻）。
- 排序分段控件（Segmented）：容器 `surface-1` + hairline，`rounded.md`；选中项 `surface-3` + Ink；禁用项 `opacity-40` + `title` 说明。

### Panels & Cards
- 默认卡片：`surface-1` 底 + 1px `hairline` + `rounded.lg`（12px）+ 16px 内边距；hover 只把边框升到 `hairline-strong` 或底升到 `surface-2`，不做位移动画或阴影。
- 强调卡片（今日日报）：可用左侧 2px Accent 竖线 + `surface-1`，不用整卡渐变/发光。
- 侧栏、右栏面板：`surface-1` + hairline；内部小标题用 `eyebrow`（12px、字距 0.4px、Ink Subtle）。

### List Rows（信息流 / 榜单 / 日报条目）
- 一个面板 `surface-1` + `rounded.lg` + hairline 包裹所有行；行间用 `border-b hairline`（最后一行去掉），行内边距 12px 16px。
- 悬停：行背景轻升到 `surface-2`；标题文字转 Accent；不做整行发光/阴影。
- 序号/rank 用 `.num` + Ink Tertiary，前三可 Accent；热度徽章靠右；来源外链用 Ink Subtle + hover Ink；已读条目 `opacity-60`。
- 标题（14–15px，500）+ 摘要（13px，Ink Subtle，最多 1–2 行 clamp）+ 元信息（12px）。
- 热点条：2px 高，Accent 70% → 10% 单色渐隐。

### Navigation
- **top-nav**：56px 高，Canvas 底，底部 1px hairline；左侧品牌标记（Accent 方形/字符）+ 站名；中间/右侧导航链接用 Ink Subtle，当前页 Ink + `surface-2` 底或 2px Accent 下划线；右侧刷新与主题切换用 secondary/ghost 按钮。
- 移动端导航保持现有胶囊/图标按钮，触控高度 ≥40px。
- 侧栏分组：标题 `eyebrow`，条目 14px，当前项 `surface-2` + Ink，左缘 2px Accent；悬停 `surface-1`。

### Charts（来源条目数）
- 条形主色 Accent；坐标轴/网格线 `hairline`；轴标签 Ink Subtle 11–12px；Tooltip 用 `surface-3` + `hairline-strong` + `rounded.md`，无重阴影。
- 失败来源用 Warning/中性灰条并标「失败」；「沿用」用 Warning 细边或文字标记。
- 来源 Y 轴名称保持可点官网（`focus-visible` 环）。

### Daily Prose（日报正文）
- 正文 15px / line-height 1.8，Ink Secondary；标题 Ink；链接 Accent + hover 下划线；引用块/概要 `surface-1` 底 + 2px Accent 左边。
- 代码/内联等宽用 mono 栈 + `surface-2` 底。
- `.daily-prose` 的强调色统一改为新 Accent。

### Footer
- Canvas 底 + 顶部 hairline，12px Ink Subtle；链接 hover Ink；`details` 摘要用 Ink Subtle hover Ink；数据说明面板 `surface-1` + hairline。

## Do's and Don'ts

### Do
- 深色用 `#010102` canvas；按四层表面阶梯分配层级，不跳级。
- 翠绿 Accent 只用于品牌、主 CTA、focus、链接/热度强调与图表主色；每屏保持克制。
- 抬升面板 = 表面阶梯 + 1px hairline；列表用一个面板 + 行分隔线。
- 标题 500/600 权重 + 负字距；正文 400；数字 tabular-nums。
- 所有页面外层容器 `w-full`；保持 1280px 最大宽与三栏节奏。
- 所有可交互元素有 hover / focus-visible / disabled 原因；触控目标 ≥40px。
- 浅色模式保持与深色相同的层级逻辑与 Accent 语义；两套都要过 WCAG AA 对比度检查。

### Don't
- 不用 `#000000` 纯黑 canvas；不用白色/浅灰大面积背景替代深色默认。
- 不新增第二高饱和强调色（橙、粉、蓝、紫不得作为装饰主色）；语义色只用于状态。
- 不做氛围渐变、聚光卡片、彩色光晕、重投影卡片、毛玻璃叠层。
- 不用胶囊形状做 CTA 按钮（`rounded-full` 仅状态/筛选/开关/进度）。
- 不把 Accent 当卡片填充或整块背景。
- 不用衬线字体做展示标题；不把正文加粗到 700。
- 不为了视觉改掉已有功能、文案口径、热度解释、信息源筛选行为与无障碍名称。
- 不引入新字体包/新 UI 库（继续用现有 Inter + Noto Sans SC + Tailwind + lucide + Radix）。

## Responsive Behavior

### Breakpoints
| Name | Width | Key Changes |
|---|---|---|
| Desktop-XL | ≥1440px | 默认三栏（224 / 主列 / 300） |
| Desktop | ≥1280px | 三栏维持，间距略收紧 |
| Tablet | 1024–1279px | 两栏（侧栏 + 主列），右栏内容下移或折叠 |
| Mobile-Lg | 768–1023px | 单列；顶部导航保持紧凑；信息源筛选进 `<details>` |
| Mobile | <768px（验证 390px） | 单列；标题降级（display-xl → 32px）；卡片内边距 12–16px；触控目标 ≥40px |

### Touch Targets
- 按钮/链接触控高度 ≥40px（紧凑图标按钮至少 32×32 并带 `aria-label`/`title`）。
- 表单与开关行整行可点或 ≥44px 触控区。
- 移动端不出现横向滚动；头部、筛选面板、刷新按钮不挤爆。

### Collapsing Strategy
- 顶部导航：保留现有移动端分组胶囊与刷新/主题图标按钮。
- 侧栏「信息源筛选」：桌面侧栏默认收起可展开；移动端收进原生 `<details>`；内部 5 组独立折叠保持。
- 三栏 → 两栏 → 单列；右栏卡片在移动端按内容优先级堆叠（简介/日报卡 → 失败源 → 数据说明 → 怎么用 → 图表）。
- 列表虚拟化策略保持（分组 > 120 条启用虚拟列表 + SSR 前 24 条预览）。

### Image & Icon Behavior
- 仅用 lucide 线性图标，尺寸 12/14/16px，颜色随文字 `currentColor`；不用彩色插画或大图。
- 站点 favicon 保持现有 SVG，可更新为 Accemt 绿底/黑字风格（可选，不改文件名）。

## 浅色模式（补充）

Linear 原版只有深色；本站保留浅色模式（`data-theme="light"`），按同一逻辑反转表面阶梯：

- Canvas `#ffffff`；Surface 1 `#f6f7f8`；Surface 2 `#eef0f2`；Surface 3 `#e6e8eb`；Surface 4 `#dfe2e6`。
- Hairline `#e4e6ea`；Hairline Strong `#cdd1d6`；Hairline Tertiary `#b6bbc2`。
- Ink `#0a0b0d`；Ink Secondary `#2a2d33`；Ink Subtle `#5c616a`；Ink Tertiary `#6f757f`（已按对比度校验，surface-1 上 4.32:1）。
- Accent `#157a54`（深翠绿，保证白底对比度）；Hover `#126e4b`（浅底上往深走）；Pressed `#0f5e40`；On Accent `#ffffff`；`--heat` 用 `#0f5e40`（小号热度徽章文字过 AA）。
- 焦点环用 Accent 50%；语义 Warning `#9a4708`（在 `warning/15` 小标上过 AA）、Danger `#dc2626`。
- 光晕/高光反向：面板顶边内高光改为 `rgba(0,0,0,0.04)` 或不加。

## 实施指南（Agent Implementation Guide）

1. **先改 token**：`src/styles/global.css` 的 `:root`（浅色）与 `[data-theme="dark"]` 按上表替换，新增 `--surface-1..4`、`--hairline*`、`--ink-secondary/tertiary`、`--accent-*` 等变量并在 `@theme inline` 暴露为 Tailwind 颜色（如 `bg-surface-1`、`border-hairline`）。
2. **清理装饰**：移除 `body::before` 径向渐晕；全局搜索 `bg-card/`、`/60`、`/80` 半透明叠层与 `shadow-`、`rounded-full`（保留合法用途：状态 pill、筛选 chip、开关、圆点）、多色渐变、`backdrop-blur`（导航可按需保留极轻）、`Noto Serif SC` 引用，逐一改为新规范。
3. **统一基础组件**：`src/components/ui/button.tsx`（8px 圆角、四变体、focus ring）、`badge.tsx`（状态/热度/AI 三风格）、`switch.tsx`、`Segmented`；再改卡片/列表/导航/侧栏/右栏/图表/日报组件。
4. **自查清单**：
   - [ ] 深/浅两套色值全部来自本规范；无硬编码杂色（来源色点除外）。
   - [ ] 无渐变光晕/投影卡片/半透明叠层；卡片 = surface + hairline + 12px 圆角。
   - [ ] 列表行分隔线清晰；悬停克制；已读淡化仍可辨。
   - [ ] 翠绿是唯一强调色；主 CTA 每屏 ≤2。
   - [ ] 所有按钮/链接/开关/折叠有 hover、focus-visible、disabled 原因与可访问名称。
   - [ ] 1440 / 1280 / 1024 / 768 / 390 无横向溢出；各分组页 main 宽度一致；移动端刷新按钮/头部不溢出。
   - [ ] 深/浅色关键文本对比度 ≥ WCAG AA（正文 4.5:1，大字 3:1）。
   - [ ] 功能零回归：信息源筛选（分组独立折叠、恢复全部、隐藏源即时过滤、scopeHint）、刷新三路径（最新/新版 `?r=` 重载/失败重试）、全部来源官网外链、热门榜分组筛选、日报结构化/回退渲染、上一期/下一期、搜索/排序/未读、主题切换、虚拟列表、SSR 前 24 条预览、`BASE_PATH` 子路径。
   - [ ] 既有文案与标题（第 4 轮改名后的版本）保持；不改信息架构。

## 交互与反馈规范（第 6 轮补充）

来源：`thesysdev/openui` 的 React 组件行为（Callout / Button / Tabs / Chips / FormControl / ThemeProvider）与 `VoltAgent/awesome-design-md` 多份 DESIGN.md 的通用 UX 规则（空态、禁用原因、触控、动效、焦点），经 2026-12-20 逐页点击审计后收敛为本站规则。

- **状态反馈**：筛选/搜索/隐藏来源生效后立即显示「显示 N / 共 M 条」（`role="status" aria-live="polite"`），并提供「清空筛选」一键撤销，不把当前状态藏进二级弹层。
- **空态必须给下一步**：说明发生了什么（是搜索无结果、筛选无内容还是来源被隐藏）+ 可操作按钮（清空搜索 / 查看全部条目 / 恢复全部来源），仅剩空面板视为不合格。
- **禁用必须给原因**：禁用按钮保留 `title` 或就地旁注（如「热度优先」不可用时的原因说明）；禁用态不得保留 hover 反馈。
- **sticky 只给核心导航**：顶栏 56px（移动端含横滑分组导航 ≈105px）常驻；数据过期提示条、说明性 Callout 属正常文档流，随页面滚走，不长期挤占视口；侧栏/右栏 sticky 顶部不得被头部遮挡。
- **可访问性与键盘**：每页首个可聚焦元素是「跳到主要内容」skip link（目标 `#main-content`）；DOM 中首个 heading 是页面 H1，侧栏小标题用非标题元素；图标链接必须有可访问名称（含 390px 断点）；搜索输入配 `aria-label`；`aria-busy` 标记刷新中状态；`aria-current="page"` 标记当前导航。
- **触控目标**：`(pointer: coarse)` / 移动端主控件（分段选择器、筛选 chip、刷新/主题按钮、空态按钮、折叠摘要）高 ≥40px；桌面可收至 28–32px。
- **长页导航**：日报这类数千像素长页在底部镜像上一期/下一期，并提供「回到顶部」；不要求用户手动滚回顶部。
- **动效**：只用 150ms（hover/focus）与 250–300ms（展开/指示条）两档；`prefers-reduced-motion: reduce` 下关闭过渡与平滑滚动；错误/状态信息不自动消失。
- **链接与跳转**：外链统一 `↗` 提示 + `target="_blank" rel="noopener noreferrer"`，可访问名包含「新窗口」；站内页面链接（`withBase(...)` 指向的首页/聚焦、分组、每日摘要、各期日报、搜索、关于、RSS 等）同样 `target="_blank" rel="noopener noreferrer"` 并在 `title`/`aria-label` 注明「（新窗口）」，不改变可见文字、图标与布局；页内锚点（`#main-content`、`#daily-highlights`、`#daily-section-N`）保持同页跳转；行内可点击链接保持可见 hover/focus 反馈。

## 搜索、分享与 404 规范（第 7 轮补充）

- **全站搜索 `/search/`**：沿用现有 `surface-1 + hairline` 面板与 `ItemRow` 行样式；输入框 `type="search"` + `aria-label="搜索全部内容"`，移动端高 40px / 桌面 32px；分组 chip 与 TopBoard 同语义同顺序；计数用 `role="status" aria-live="polite"`（「找到 N / 共 M 条 · 搜索「x」· 分组」）。空查询给引导 + 建议词 + 前 10 条预览，不出现空白面板；无结果给虚线空态面板 + 「清空搜索」/「查看全部分组」；索引加载失败给原因 + 「重试」。无 JS 时由 `<noscript>` 隐藏搜索岛并直出站点/分组链接与 10 条热点，不白屏。
- **搜索入口**：顶部右侧搜索图标（移动 40×40 / 桌面 32×32，`aria-label="搜索全部内容"`，`aria-current="page"` 高亮）、移动横滑导航「搜索」项、侧栏「全站搜索」条目；三处均不挤爆 390px；移动端当前项高亮查询限定在 `[data-mobile-nav]` 内，避免与顶栏搜索图标冲突。
- **404 页**：`noindex`、无 canonical/JSON-LD；保留 Header 与 skip link，首个 heading 为 H1「没有找到这个页面」；给「返回聚焦 / 查看每日摘要 / 全站搜索」按钮与全部分组快捷链接，按钮触控 ≥40px。
- **分享与 SEO**：`public/og-image.png` 1200×630（深色 canvas + 翠绿标识 + 站名/副标题/统计，无渐变投影）；页面 head 由纯函数 `src/lib/seo.ts` 输出 canonical / Open Graph / Twitter card / theme-color（深 `#010102`、浅 `#ffffff`）/ JSON-LD（全站 WebSite + SearchAction；日报 Article）；只有配置 `SITE_URL` 时才输出绝对 URL，本地构建不出现 localhost 或占位域名；`/daily/` canonical 指向最新一期，`/search/` canonical 不带查询串。
- **订阅文件**：`/rss.xml`（每期日报一条，最近 30 期）、`/sitemap.xml`（首页/聚焦 + 各分组 + 每日摘要 + 各期日报 + 关于本站，随日报期数增长）、`/robots.txt` 由构建期端点生成；页脚信息条提供站内「RSS 订阅」链接（40px 触控）。
- **文案口径**：搜索范围说明「覆盖全部 N 条内容，不受信息源筛选隐藏设置影响」；不写「实时」「全网」等超出数据能力的话术。

## 质感与工艺规范（第 8 轮补充）

> 本轮按「editorial intelligence terminal」方向重做视觉工艺，以下条目**覆盖前文冲突处**（Elevation & Depth 的「不使用投影」与「保留热度条渐变」、Charts/List Rows 的渐变条、浅色模式的顶边高光方向，以及 Do's/Don'ts 中与下列规则冲突的表述）。参考：Linear/Raycast/Vercel Geist 表面系统与 FT Origami 排版刻度。

### Token 变更（`src/styles/global.css`）
- **删除**：`--accent-glow`、`--canvas-glow`（不再使用绿色光晕与画布径向光）。
- **新增**：`--panel-highlight`（深 `rgba(255,255,255,.06)` / 浅 `rgba(255,255,255,.8)`）——面板顶边 1px 内高光；`--panel-top`、`--panel-shade`、`--hairline-soft`、`--grid-line`、`--grain-opacity`、`--mark-from/to/ink/highlight`（品牌字标渐变与内高光）。
- **修改**：`--shadow-panel` 深 `0 12px 28px -20px rgba(0,0,0,.7)` / 浅 `0 10px 24px -18px rgba(15,23,42,.18)`；`--shadow-raised` 深 `0 18px 36px -20px rgba(0,0,0,.8)` / 浅 `0 16px 32px -18px rgba(15,23,42,.22)`（单层柔和托底，不再叠加多层纯黑投影）；`--grain-opacity` 深 `.045` / 浅 `.03`；`--grid-line` 均为 `.04`。

### Utility 变更
- `panel`：`surface-1` + 1px `hairline` + 顶边 `inset 0 1px 0 var(--panel-highlight)` + 很轻的 `--shadow-panel`；层级**主要靠表面亮度阶梯 + 顶边内高光**，阴影只是托底。
- `panel-inset`：面板内部小块（无投影，`hairline-soft` + 半透明 `surface-2`）。
- `grid-bg`：masthead / 404 主视觉的极淡 44px 几何网格底纹（opacity `.04`，向下渐隐），仅用于这两类主视觉面板。
- `brand-mark`：翠绿渐变 + 顶边内高光（无外发光）。
- `kicker`：11px / `letter-spacing .12em` / uppercase / 500，用于分区眉题与数据说明。
- `reveal`（0.5s 上升渐显）、`bar-grow`（0.6s 热度条从 0 展开）：只用于首屏一次性进入，不用于常规交互；`prefers-reduced-motion: reduce` 下统一关闭（含 `animation-delay`）。
- `hover-lift` **已删除**，改为 `panel-hover`：只过渡 `border-color / background-color / color`，`150ms ease`，**无位移、无缩放、无光晕**。
- `body::before` 极细颗粒噪点（`feTurbulence` 内联 SVG，`fixed`、`z-index 35`、`pointer-events:none`、`opacity: var(--grain-opacity)`）。

### 视觉与排版规则
- **单一光源**：全站只在面板顶边有 1px 内高光；禁止霓虹光晕、大渐变、彩色渐隐热度条、`box-shadow` 外发光；图标/主按钮/开关不再外发光。
- **中文标题不使用负字距**（数字/日期用 `.num` 保留 tabular 与紧凑字距）；英文眉题可用 uppercase + `0.12em` 字距。
- **日报正文**：段落与今日概要 `max-width: 65ch`，长文不横跨整栏。
- **图表**：来源条目数为服务端直出的纯 CSS 条形图（不再 import recharts，客户端零 JS）；热度条与柱状条用实色 `primary`（TopBoard 行内热度条 2px、`primary/60`、内缩并上移避开行分隔线），不用渐变。
- **悬停/动效两档**：悬停只变颜色/底色/边框 `150ms`，不做位移或缩放；开关/输入框等 `200ms`；展开/指示条 `200–250ms`；一次性进入动效 `reveal 0.5s` / `bar-grow 0.6s`。
- **玻璃**：`backdrop-blur` 仅限 sticky Header（全站当前唯一使用处）。
- **404**：页码「404」用纯色 `primary`，不用渐变文字。

## 本期总览卡规范（第 9 轮补充）

日报页顶部以「本期总览」卡作为唯一的本期总结与数字汇总处；首页「今日日报」卡共用同一份摘要与说明文案。纯函数 `src/lib/daily-overview.ts` 负责摘要解析/回退与分组分布。

### 摘要规则（`resolveDailyOverview(doc)`）
- 文档自带「今日概要」优先（`source: "overview"`）；压缩空白。若结尾是 `…`/`...`（数据侧旧版截断在半句），退到最近一个完整分句并补句号；只有省略号时视为无内容。卡片上不出现悬空半句。
- 无「今日概要」时由结构化数据确定性生成（`source: "generated"`）：①规模（共 N 条、来自 M 个来源、分布在 K 个分组）②分布（「最多」与「次之」分组名加「」及占比；仅一个分组时写「全部条目来自 X」）③要点（今日要点共 N 条，首位来源名与标题）。只用文档已有字段，不补外部事实，不用省略号，每句以句号收尾。
- `doc.unknown`（回退原始 Markdown）或无可用数据 → 返回 `null`，整卡不渲染，不出现空卡片。
- 生成摘要须在卡片底部标注「根据本期分组与要点数据整理」（常量 `DAILY_OVERVIEW_GENERATED_NOTE`）；首页 `latestDailyDigest()` 返回 `overview` + `overviewGenerated`，复用同函数与同文案。

### 卡片构成（`src/components/daily/DailyOverviewCard.astro`）
- `section#daily-overview`：`panel` + 左侧 2px `bg-primary` 竖条 + `reveal`（延迟 60ms）；眉题「本期总结 · Summary」，`h2`「本期总览」。
- 叙述段落 `max-w-[65ch]`、15px/1.9（`sm` 16px）、`text-ink-secondary`。
- 关键数字一行三格 `dl`（本期条目 / 信息来源 / 覆盖分组），上下 `hairline-soft` 细线，数字 22/26px `.num`，缺失值用「—」。
- 各组占比：按条数降序、同数按原顺序；色点（分组 accent，仅小圆点）+ 分组名 + 实色 `primary` 条（`bg-hairline` 轨道，`bar-grow` 错落展开，`--reveal-delay` 递增）+ 条数 + 占比；整行链接到 `/group/<id>/`（`aria-label` 含分组、条数、占比、「进入分组」），`min-h-10` 移动 / `min-h-8` 桌面，hover 只换底色；无分组页时降级为静态行并给 `title` 说明。
- 底部：抓取时间（`.num`，`whitespace-nowrap`）+ 生成说明；卡内刷新控件独占一行。
- 主体全部服务端直出，无 JS 仍完整可读；`doc.unknown` 回退原始 Markdown 时不渲染本卡。

### 卡内刷新（`src/components/daily/OverviewRefreshButton.tsx`，`client:load`）
- 复用 `useFeedRefresh(generatedAt, { watchVisibility: false })`：页面重新可见的静默检查只由顶栏 `RefreshButton` 负责，卡内不重复请求 `/meta.json`。
- 语义：静态站的「刷新」= 检查是否已发布新构建（`generatedAt` 更新才带 `?r=` 重载），不得暗示 AI 重新生成总结。`aria-label`「检查站点是否已发布新构建」，`title` 注明站点每 2 小时自动更新（与 `fetch.yml` cron `0 */2 * * *` 一致），空闲说明文案「站点每 2 小时自动更新，这里只检查是否已有新构建。」
- 状态：空闲说明 → `checking`（禁用 + `aria-busy="true"` +「正在检查是否有新构建…」）→ `latest`（「已是最新，当前页就是最新一期」，3 秒后回落说明）→ 失败（`text-warning`，原因「网络不可用 / 站点返回 N / 返回内容格式异常 / 返回内容缺少更新时间」，保留不消失，按钮变「重试」）。`update-available`（仅顶栏静默检查可触发）显示「发现新构建，点击「刷新」即可载入」。
- 说明与状态叠在同一格（`grid` 同行互换），行高 `min-h-5` 固定，无布局跳动；状态区 `role="status" aria-live="polite"`。
- 触控：按钮 `h-10 min-w-10` 移动 / `sm:h-8` 桌面，`focus-visible` ring 沿用 Button。

### 数字去重与页面分工
- 本期数字只在总览卡出现一次：条目 / 来源 / 覆盖分组 / 各组条数与占比。
- 页头 masthead 只留面包屑、眉题、H1「AI 日报 · 日期」与上一期/下一期，不放统计条。
- 右栏为「本期目录」（`nav[aria-label="本期目录"]`：今日要点 `#daily-highlights` + 各分组 `#daily-section-N`，目标 `scroll-mt-24` 避开 sticky 头部）加「历史日报」，不重复数字。
- 详情各 section 标题上的「N 条」保留为分区就地标签；移动端历史折叠、今日要点、分组 sections、底部导航、空态、`doc.unknown` 回退渲染保持原样。
- 首页「今日日报」卡保持紧凑：复用回退摘要与生成说明（段落下方 11px 说明），不加数字/占比/刷新按钮（顶栏已有全局刷新）。

## 首页热门榜周榜规范（第 10 轮补充）

首页「全站热门 Top 10」（`TopBoard`）扩展为日榜 / 周榜双周期榜单，不新增页面或卡片。数据契约见 `docs/contract.md`「首页周榜（第 10 轮新增）」：构建期由 `loadWeeklyBoard()` 读取 `data/YYYY-MM-DD.json` 近 7 天归档，经 `buildWeeklyBoard` 汇总后作为 `weekly` prop 传入（纯函数在 `src/lib/weekly-board.ts`）。

### 周期切换（`src/components/feed/BoardPeriodSwitch.tsx`）
- 两枚 `aria-pressed` 按钮组成分段控件（`role="group"`，`aria-label="榜单周期"`）：日榜（`CalendarDays`）/ 周榜（`CalendarRange`），默认日榜；左右方向键可切换并移动焦点。
- 外观与分组 chips 同族但区分形状：容器 `rounded-lg`（8px）+ `border-hairline` + `bg-surface-1/70` + `p-0.5`；选中 = `bg-surface-3` + 1px `ring-hairline-strong` + 顶边内高光，未选中 = `text-muted-foreground` hover `surface-2`；`focus-visible` 沿用 2px `ring-ring/50`。
- 触控：`h-10`（移动 40px）/ `sm:h-8`（桌面 32px），与 chips 一致。位置在标题区下方工具栏左侧，分组 chips `sm:ml-auto` 在右侧；390px 自动折成两行（切换在上、chips 横向滚动在下），不横向溢出。
- 切换周期保留当前分组与隐藏源筛选；标题区徽章与说明行随周期切换。

### 周榜语义与徽章
- 标题徽章：日榜保持「按热度」；周榜显示「周榜 · 近 N 天」（N = `days.length`，无归档时只写「周榜」）。「按最新」退化徽标：日榜沿用 `!hasHeatData`；周榜仅在 `weeklyScoped.length > 0 && !weeklyScopeHasScore`（范围全未计分）时显示，范围为空不显示。
- 条目行（复用 `ItemRow` 的可选 `scoreBadge` / `metaBadge` / `heatTitle`，不传时行为不变）：
  - 主徽章（右侧上方）：已计分（`scoredDays > 0`）用 heat 变体 `累计 N 分`（`totalScore`，`h-6`、11.5px、`.num`），悬停说明写「近 N 天归档累计 X 分（M 天计分…）」；未计分用 secondary `未计分`，悬停说明写清排在计分条目之后按发布时间排列。
  - 原始热度小徽章（右侧下方，`secondary` `h-5` 10px）：仍是来源自己的 `heatLabel`；`heatTitle` 覆盖为「与周榜累计分无关」的说明，禁止显示日榜默认的「该来源没有排名分数」提示。
  - 元信息行在「+N 源」与时间之间插入 `上榜 N 天` 小胶囊（`border-hairline-soft` + `bg-surface-2`，`text-ink-secondary`），悬停说明「近 N 天归档里出现过 N 天」；时间基准仍为 `generatedAt`。
- 表头第三列：日榜「热度」；周榜「累计分」。
- 热度条口径：日榜不变（`heatScore` 0–100 直接作宽度）；周榜宽度 = `totalScore / 整张周榜候选池的最高累计分`（分母不随分组 / 隐藏源变化，切筛选时条长不跳）。两者同为 2px、`bg-primary/60`、`bar-grow` 错峰（140ms 起每行 +40ms）；周榜未计分不画条（不画空轨），`totalScore` 为 0 也不画。
- 排序与候选池完全由 `compareWeeklyEntries` / `buildWeeklyBoard` 决定（见契约），前端不再重排；隐藏源按主 `sourceId` 过滤，未读状态按条目 `id` 与日榜共享。

### 说明行与空态（周榜）
- 说明行替换为周榜口径：前缀热色胶囊「近 7 天 · 已有 N 天」（`days.length < windowDays`；满窗只写「近 7 天」），正文「同一条内容每天在自己来源内按排名计分（第 1 名 100 分、第 2 名 90 分…），多天出现就累加，再按累计分从高到低排；「上榜 N 天」是出现过的归档天数；大徽章是累计分，小徽章仍是来源原始热度，不能直接比较；累计型数字不计分；底部细条是累计分相对最高累计分的比例。」（第 11 轮起末尾追加未计分来源说明，见下）。日榜说明前半段逐字不变（第 11 轮追加见下）。
- 无归档空态（`weekly.entries.length === 0`）：虚线面板 + `CalendarRange` 图标 +「还没有可用的归档，周榜暂时为空」+ 说明「周榜由每天的归档累计而成，目前还没有读取到任何一天的归档数据；日榜不受影响。」+「查看日榜」按钮切回日榜。
- 有池但当前范围为空：沿用遮眼图标空态；有隐藏源时给「恢复全部」，否则写「这个分组在近 7 天归档里没有内容」。

## 产品与营销规范（第 11 轮补充）

本轮是产品经理 / 市场营销视角的一轮：重写首屏定位、让「怎么用」在所有宽度可见、给日报补传播入口、把热榜的计分范围如实写清，并新增信任页「关于本站」。不做营销大字号 hero（沿用现有 Linear 面板语言），不新增依赖，不新增 localStorage 键，不引入第三方追踪脚本，不使用虚构订阅数 / 读者数。

### 首屏定位（`src/pages/index.astro`、`Layout.astro`、`rss.xml.ts`）
- 眉题改为 `AI 日报 · 每 2 小时更新`（替换「每日情报」，与页脚频率口径一致）。
- H1 改为 `今日 AI 与开源热点`（含对象词；30px / 40px 字号与不换行约束不变）。
- 副标题改为 `跨 {feed.sources.length} 个来源聚合的 {feed.items.length} 条内容 · 按分组看全部，点开直达原文`（数字继续动态插值）。
- 首页 `<Layout title="今日 AI 与开源热点 · AI 日报">`；`Layout.astro` 默认 description 与 `SITE_DESCRIPTION` 为 `聚合 GitHub 热榜、AI 新闻、官方动态、论文、Newsletter 与中文源，按热度排序并直达原文；可订阅 RSS。`（第 12 轮加入「厂商官方」，第 14 轮改名「官方动态」）；`rss.xml.ts` 的 `CHANNEL_DESCRIPTION` 同步为同一句。`daily-description.ts` 的 `FALLBACK_DESCRIPTION` 不动（有测试精确断言）。
- 全文禁用词：实时、全网、最全、AI 摘要（当前 `summarySource === "ai"` 为 0 条）、每天 0 点发布。不造任何订阅数 / 读者数。

### 「怎么用」全宽度可见（`UsageTips.astro`、`index.astro`）
- `UsageTips.astro` 增 `variant?: "panel" | "list"`（默认 `panel`，行为不变）。`list` 只输出原 5 条提示的 `<ul>`（不输出 `<section>` 与 `<h2>`，避免与 xl 右栏出现两个同名标题）。
- `index.astro` 的 `<div class="space-y-3 xl:hidden">` 内新增第一只 `<details class="group panel overflow-hidden">`，`<summary>` 文案 `怎么用`，箭头沿用同块内现有 SVG；内容为 `<UsageTips variant="list" />`。原 5 条文案逐字不变。`xl` 及以上该块隐藏、右栏显示，任意宽度只出现一份。分组页与日报页不引入。

### 日报传播行（`DailyPage.astro`、`DailyDigestCard.astro`）
- 日报页页头（H1 与上一期/下一期行下方、`header` 内）加一行操作：`复制本期链接` 按钮 +（支持时）`分享` 按钮 + `RSS 订阅` 链接；首页「今日日报」卡头部（「查看完整日报」旁或下方）同样提供 `复制本期链接` 与 `RSS 订阅`（不挤占移动端首屏，不改变卡片原有层级）。
- 文案：按钮 `复制本期链接`；链接 `RSS 订阅`（`href={withBase("/rss.xml")}`）；成功状态 `已复制本期链接`（2 秒后恢复）；失败状态 `复制失败，请手动复制地址栏链接`。`分享` 按钮仅在 `typeof navigator.share === "function"` 且 `window.isSecureContext` 时渲染（水合后出现，SSR 不输出），调用 `navigator.share({ title, url })`，用户取消（`AbortError`）不显示错误。
- 复制地址为永久链接：日报页 `/daily/<date>/`，`/daily/` 聚合页指向最新一期 `/daily/<latest>/`，首页 `/`。点击时才读取 `location`，首屏 HTML 不含动态值，避免水合不一致。
- 复制实现顺序：`navigator.clipboard.writeText` → 失败回退 `document.execCommand("copy")`（临时 textarea）→ 仍失败显示失败文案。
- a11y：按钮 `type="button"`，触控 `h-10` 移动 / `sm:h-8` 桌面，`focus-visible:ring-2 ring-ring/50` 同族；状态文本 `role="status" aria-live="polite"`。
- 不放进 `Header`（移动顶栏已 56+105px sticky，再放按钮会挤爆并破坏 `centerActiveNavItem`）。

### 热榜说明行补全计分范围（`TopBoard.tsx`）
- 日榜 `DAILY_HEAT_NOTE` 末尾（「…不参与计分。」之后）为：`Newsletter、中文源与官方动态暂未提供排名分，不进入按热度榜；把分组切到这三组时会改为按发布时间排列。` 前半段逐字不变（第 12 轮把「与」改为顿号并加入该组，第 14 轮随分组改名为「官方动态」）。
- 周榜 `WEEKLY_HEAT_NOTE` 末尾：`Newsletter、中文源与官方动态暂未提供排名分，不计入累计分。`
- 说明行保持常显，不写死条数；排序、分组 chips、空态、「按最新」徽标不变。

### 关于本站（`src/pages/about.astro`）
- 纯静态 Astro 页（不挂内容岛，全部内容在 SSR HTML 中，禁用 JS 也能读全；只继承 Layout / Header 固有的刷新、主题、过期提示 3 个壳层岛），`title="关于本站 · AI 日报"`，`canonicalPath="/about/"`，复用 `Layout` + `Header`（不新增顶栏导航项；不得高亮错误导航项），正文可用单列居中或复用 `Sidebar`（由 designer 定）；沿用 `panel` / `kicker` / `.num` 面板语言，不做大字号 hero。
- 内容（中文原意，可润色但事实须与现状一致，数字一律构建期动态插值）：① 定位一句「一页看完今天 AI 与开源热点」；② 怎么工作（每 2 小时抓取 {N} 个来源 → 同一链接合并去重 → 来源内按名次计分（第 1 名 100、第 2 名 90…）再合并排序 → 写入每日摘要并按日期归档）；③ 数据来源与口径（各分组及各来源列表，只列有来源的分组、分组数动态插值，来源名链到 `sources[].site`，口径同页脚「数据说明」）；④ 更新与归档（每 2 小时抓取、当天日报为当日最新快照、历史日期以归档为准、已有 {K} 期）；⑤ 隐私（无需注册 / 无账号 / 无第三方追踪脚本 / 偏好仅保存在本机浏览器）；⑥ 已知不足（Newsletter、中文源与官方动态暂无排名分；AI 概要需在仓库配置 LLM Secrets 才会出现在 CI 生成的日报里，未配置时按分组与要点确定性整理；周榜取决于已有归档天数）；⑦ 开源与反馈（GitHub 仓库 `https://github.com/dubuqiangu/ai-daily`、Issues、`RSS 订阅`）。
- 页脚（`Layout.astro`）底部信息行加入 `关于本站`（`withBase("/about/")`）与 `GitHub 开源仓库`（站外，`target="_blank" rel="noopener noreferrer"`）两个文字链接，RSS 订阅按钮保留。

### SEO 卫生
- `/search/` 页面传 `noindex`（`Layout noindex` → 输出 `meta robots noindex`，不输出 canonical 与 JSON-LD）。
- `sitemap.xml` 去掉 `/search/`，加入 `/about/`（`lastmod` 取 `generatedAt` 东八区日期）；总数仍为 10 个地址。

## 站内链接新标签页规范（第 13 轮补充）

来源：用户反馈在「官方动态」（时称「厂商官方」）点条目标题偶尔在当前页打开，要求所有站内链接都在新标签页打开。站点自身 HTML 与无头点击复核均已确认外链带 `target="_blank" rel="noopener noreferrer"`；用户浏览器里的 Tampermonkey 脚本「网页加速器」（instant.page 分支）开启「加速链接在当前页打开」时会在悬停 ≥65ms 后把任意链接的 `target` 改写为 `_self`，是偶发同页打开的来源，与本规范不冲突（本规范只约束站点输出）。

- **范围**：所有站内页面 `<a>`（`href` 来自 `withBase(...)`：首页/聚焦、分组、每日摘要、各期日报、搜索、关于本站、RSS）一律加 `target="_blank" rel="noopener noreferrer"`；共 30 处源码位置（`Header`、`Sidebar`、`Layout` 页脚、`GroupCards`、`DailyDigestCard`、`FeedList` 空态、`DailyPage` 面包屑/上下期/分组入口/完整列表、`DailyOverviewCard` 占比行、`DailyHistory` 日期、`IssueShareBar` RSS、`search.astro` noscript 回退、`404.astro`、`about.astro` RSS）。
- **a11y 提示**：沿用外链约定，可访问名包含「新窗口」——已有 `aria-label` 的写进 `aria-label`，否则用 `title`（如「分组名（新窗口）」「查看 YYYY-MM-DD 日报（新窗口）」「订阅每日摘要 RSS（站内文件，新窗口）」）；`aria-current="page"`、`focus-visible` 环与触控高度不变。
- **不改为新标签页**：页内锚点（skip link `#main-content`、日报「回到顶部」、目录 `#daily-highlights` / `#daily-section-N`）保持同页跳转；外链保持原样（已带 `↗` 与 `_blank`）。
- **不改可见外观**：不新增可见文字、箭头或图标，不新增 JS、依赖、`onOpen` 逻辑与 localStorage 键；排序/筛选/主题/刷新/复制/分享/来源面板等按钮控件不是链接，不改。
- **关于本站文案**：隐私条目如实说明「外链直接在新窗口打开原文，不经过本站跳转与计数；站内页面链接也在新标签页打开，页内锚点仍在当前页跳转」。

## 分组改名：官方动态（第 14 轮补充）

来源：用户反馈「厂商官方」这个名字不好听，选定新名 **官方动态**。只改展示名，不改 `group: "official"` 这个 id、分组顺序、颜色、description 与短 chip。

- 展示名「厂商官方」→「官方动态」出现在：`src/lib/data.ts` 的 `GROUPS.label`、`scripts/generate-daily.ts` 的 `GROUP_TITLES.official`、`SITE_DESCRIPTION` / `CHANNEL_DESCRIPTION`、`/search/` description、`/about/` 文案（工作流程、已知不足小标题与正文）、`TopBoard` 的 `DAILY_HEAT_NOTE` / `WEEKLY_HEAT_NOTE`、`README.md`、`sources.yaml` 分组注释。
- 短 chip 仍为「官方」（`TopBoard`、`search.ts`、`sources.yaml` 分组注释里的短名）；description 仍为「AI 公司官网与官方账号的一手发布」。
- 历史归档 `docs/daily/*.md` 中已生成的 `## 厂商官方` 标题不改写；`src/lib/daily-document.ts` 的 `GROUP_ALIASES` 对 `official` 同时保留「官方动态」「厂商官方」「官方」三个关键词，新旧归档都能解析。下一期起生成的日报标题使用「官方动态」。
- 日报页（`DailyPage.astro`）的分组标题、`aria-label` 与目录项统一显示 `section.groupLabel ?? section.heading`，因此旧归档（含 `## 厂商官方`）在页面上也显示当前分组名「官方动态」；`DailyOverviewCard` 已按 `GROUPS.label` 展示。
- 排序口径不变：该组 31 个源都没有 `heat` → `heatScore = null` → 按 `publishedAt` 倒序（同时间按 id），不进入按热度日榜、不计入周榜累计分。

## 信息聚焦（第 15 轮补充，第 16 轮按审查修订）

来源：用户反馈信息源很多、精力有限、可能有重复，要求在此之上做「信息聚焦」，看到当日/周/月最精彩的信息，并指定**默认首页就是聚焦页面**。方案调研了 Techmeme（每事件 1 条 leader + 多源列表）、Hacker News（时间衰减 / best 不看时效）、TLDR 等日报（固定条数 + 固定板块 + 增量窗口）、HF Daily Papers（按日归档 + week/month 切换）、GitHub Trending（日/周/月同一指标 + 快照差值）、Import AI / 机器之心（焦点 + 重要动态配额）。

- **首页结构**：`index.astro` 在 masthead 之后、`DailyDigestCard` 之前渲染 `<FocusBoard client:load boards={loadFocusBoards()} sources={feed.sources} />`（`src/components/focus/FocusBoard.tsx` + `FocusEntryRow.tsx` + `focus-rules.ts`，React island）；原有「今日日报」卡、全站热门榜、按分组浏览、折叠区与右栏全部保留在下方。`Header.astro` 导航首项 `label` 由「总览」改为「聚焦」（`href` 仍 `/`），品牌链接 `aria-label` 改为「AI 日报 · 返回聚焦首页（新窗口）」。masthead 文案不改。404 / 每日摘要面包屑 / 搜索页 noscript 回退 / FeedList 空态里的「总览」同步改为「聚焦」。
- **周期与条数**：`FocusPeriod = daily | weekly | monthly`，`FOCUS_WINDOW_DAYS = 1 / 7 / 30`，`FOCUS_BOARD_SIZE = 8 / 10 / 12`。窗口为归档日（东八区日历日，`dateStampShanghai` 文件名）闭区间 `[anchor - (windowDays - 1), anchor]`，`anchor` 为最新合法归档日；归档不足时按已有天数，并在范围徽章如实显示「近 7 天 · 已有 K 天归档」/「近 30 天 · 已有 K 天归档」。**时间锚点** `anchorEnd` 取归档 JSON 的 `generatedAt`（若可解析），缺省回退 `anchorDate` 的东八区当日 23:59:59.999（`T15:59:59.999Z`）。daily 候选 = 最新归档日条目：`github / ai-news / papers` 全收；`official / newsletter / cn` 只收 `publishedAt` 可解析、`published <= anchorEnd` 且 `anchorEnd - published <= 48h` 的（未来时间戳直接丢弃；GitHub 无发布时间视为当日快照）。weekly / monthly 收窗口内全部归档条目。合法 `anchorDate` 但窗口内没有任何归档时返回空榜（`anchorDate: ""`、`days: []`）。
- **去重（事件簇）**：先按规范化 URL 合并（跨天、跨来源，含 `matchedSources`）；再对时间相差 ≤3 天（缺时间时要求归档日有交集）、任一 unit 非 `github` 组、且标题相似度 ≥ 0.6 的 unit 做并查集合并（**允许同来源与同厂商合并**：同厂商官网 + YouTube 同题、同一来源在不同天发的同一事件近重复标题都会合为一条）。标题分词：ASCII 词 ≥3 去停用词（含 launches/announces/releases/introducing/update/available 等）、CJK 连续段 bigram（丢弃单字段）、数字/版本 token（`\d+(?:\.\d+)*`）。相似度取三路 Jaccard 最大值：合并集；ASCII 路径（双方 ≥3 词且交集 ≥2）；CJK 路径（双方 ≥3 且交集 ≥3）。数字冲突守卫：双方数字 token 均非空且无交集（如 5.6 vs 5.7、GPT-5 vs GPT-5.1）直接不合并。URL 单元内任一条目标题命中即可合并。同厂商官网 / YouTube / X / 微博 / B 站算 1 家机构（`sourceOrgId`，只用于 `sourceCount` / 共现分）。**高频词截断**：文档频率阈值改为相对值 `Math.max(400, floor(units.length × 0.25))`（第 16 轮前为绝对值 200，30 天窗口会把 `claude/openai/模型` 等关键合并词整段跳过）；遍历 posting 时直接对 `findRoot(a) !== findRoot(b)` 的 unit 对做 `canMergeUnits` 后 union，不再构造全局候选对字符串 Set；结果与处理顺序无关、两次构建 deepEqual。簇内 leader 规则：`heatScore` 降序 → 非 YouTube 优先 → 有摘要优先 → `publishedAt` 降序 → `id` 升序。**来源计数与相关报道同源**：`sourceCount = 簇内机构数`（含 leader 机构）；`related` 按机构聚合（每个 `org !== leaderOrg` 生成 1 条代表），有独立 leader 的机构取 `compareRelatedUnits` 最优 unit 的 `{sourceId, orgId, title, url, group}`，仅通过同链接（`matchedSources` 或同 URL 其它 occurrence）出现的机构填 `{sourceId: 该机构一个非 leader 来源（字典序稳定）, orgId, title: null, url: null, group: null}`；排序为有标题/链接的在前、仅同链接的在后；截断 `MAX_RELATED = 8`，`relatedTotal = sourceCount − 1`（不截断）。标题尾部系列名/来源后缀（如 `| 12 Days of HolidAIs`）不剥离（剥离会误并同系列不同期视频，记为已知边界）。实测 7 天归档：Claude Opus 5.6 合 1 簇（7 家、24 次出现）、OpenAI Voyager 官网 + YouTube 合 1 条、Gemini Helium 1 簇；已知边界：同活动不同场次标题（如 `…: Mirendil Office Hours` 与 `…: Modal Office Hours`，Jaccard 恰 0.6）可能误并，UI 通过展开「另有 N 家来源报道」让用户看到各来源标题。
- **聚焦分（0–130，确定性、不调 LLM）**：热度分 0–60 = 窗口内单日最高 `heatScore` × 0.6（无分来源记 0，不伪造）；共现分 0–30 = `min(30, (机构数 − 1) × 10)`；持续分 0–20 = 周/月 `min(20, (scoredDays − 1) × 4)`，`scoredDays` = 有数值 `heatScore` 的归档天数（**不再用 `daysOn` 兜底**：未计分来源的滚动列表出现次数不放大持续分；`daysOn` 仅保留为信息字段），日榜 0；首发分 0–10 = 簇内同时含 `official` 与任一非 `official` 分组来源（不再要求 leader 是官方）；时效分 0–10 = 日/周：`publishedAt` 缺失/不可解析/晚于 `anchorEnd` 记 0，否则 `age ≤ 24h` 满分，再每多 1 天 −3（`max(0, 10 − 3 × ceil((ageHours − 24) / 24))`），月榜 0。理由标签 `multi-source / top-of-source / persistent / official-first / fresh` 固定顺序输出，**不在条目上显示聚焦分数字**；`fresh` 仅在真实时间戳且 `age ≤ 24h` 时出现（未注明时间或未来时间不再推「24 小时内」）。
- **配额**：`MIN_FOCUS_SCORE = 30`，**取消每组保底**；按 `compareFocusEntries`（`focusScore` 降序 → `publishedAt` 降序 → `id` 升序）贪心选取：先 `focusScore ≥ 30` 且每组 ≤3 条、同一 `sourceId` ≤2 条 → 未满时放宽组上限（仍守来源 ≤2、仍要求 ≥30）→ 仍未满时放宽来源上限（仍要求 ≥30）。达标条目不足时榜单如实少于 8 / 10 / 12 条，不补低分条目（因此日榜可能出现 0 条达标的空态）。最终 `entries` 按分降序。
- **UI 文案**：kicker `Focus · 信息聚焦`；标题 `今日聚焦 / 本周聚焦 / 本月聚焦`（`h2` 只含标题文字，范围徽章在其外，保证可访问名干净）；范围徽章；透明行 `候选 N 条 → 合并为 M 个事件 → 选出 K 条`；常显口径行 `同一事件只留 1 条（同一链接，或标题高度相似的多篇报道合并）；按源内名次分、多来源共现、持续在榜与时效综合排序，并限制每组与同一来源的条数。这不是原始热度榜。` + `<details>`「怎么选出」完整权重说明（合并项说明同厂商官网与视频、同来源跨天近重复会合并；版本号冲突或 GitHub 仓库不合并；配额说明每组 ≤3、同来源 ≤2、聚焦分 ≥30 才入选、不足不补）。理由 chips：`{sourceCount} 家来源报道`、`今日源内第 1`（周/月 `源内第 1`）、`在榜 {scoredDays} 天`、`官方首发`、`24 小时内`。相关报道用 `<details>`「另有 N 家来源报道」，只要 `relatedTotal > 0` 就渲染，summary 用 `relatedTotal`；有 `title/url` 的行是外链（`_blank` + `rel` + 「（新窗口）」提示），仅同链接收录的行显示来源点 + 来源名 + 「同链接收录」；`relatedTotal > related.length` 时末尾加「其余 N 家略」。`FocusPeriodSwitch` 按钮带 `aria-pressed`、`aria-controls`，键盘支持左右方向键与 `Home`/`End`。不引入 hidden/read 状态（构建期预计算，不随信息源筛选变化）。
- **空态**：无归档（`days.length === 0`）→ 日榜「还没有可用的归档，聚焦榜暂时为空」；周/月「周榜/月榜由每天的归档累计而成，目前还没有可用的归档」+ 切回今日按钮。有归档但无达标条目（`days.length > 0 && entries.length === 0`）→ 日榜「今日没有达到入选门槛的条目」+ 说明「聚焦榜只收聚焦分 ≥ 30 的条目，不补低分条目」+ 切到周榜按钮；周/月如实说明「近 N 天已有 M 天归档，但没有条目达到入选门槛」+ 切换按钮。周/月档归档不足仍如实显示已有天数。
- **关于本站**：新增「信息聚焦」说明与已知不足（周/月榜随归档天数累积，月度窗口需约 30 天归档才完整；同系列活动不同场次可能合并；标题尾部系列名不剥离；短标题可能漏并；聚焦榜为构建期快照，不随隐藏源/已读变化）。

## Known Gaps

- 信息聚焦：标题近重复聚类阈值（0.6）、配额权重（每组 ≤3、同来源 ≤2、门槛 30）与高频词相对阈值（`max(400, 25%)`）为经验值，需用真实归档持续抽查误并/漏并；月榜在归档不足 30 天时只是「已有天数」口径；日榜达标条目可能少于 8 条甚至为空（不补低分条目）。中文粗体可用 Noto Sans SC 700 包，但正文避免 700。
- Linear 原规范无浅色模式，本规范浅色色值为按同一阶梯逻辑补充，需在实现后做对比度与截图复核。
- 来源身份色（`sourceColor`）不是 Linear 规范的一部分，保留但需收敛饱和度，避免与翠绿强调色竞争。
- 不做营销页/落地页的大字号 hero；本规范的字号阶梯已按资讯面板收敛。
