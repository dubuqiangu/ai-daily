// 可选的 AI 摘要：OpenAI 兼容 /chat/completions（逐条摘要 + 今日概要）
// 任何失败返回 null，由调用方跳过 AI 部分，绝不中断流程
import { clampOverviewAtSentenceBoundary, truncateChars } from "./text.ts";

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export function resolveLlmConfig(): LlmConfig | null {
  const baseUrl = process.env.LLM_BASE_URL?.trim();
  const apiKey = process.env.LLM_API_KEY?.trim() || process.env.FURRYVG_NIM_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim();
  if (!baseUrl || !apiKey || !model) return null;
  return { baseUrl: baseUrl.replace(/\/+$/, ""), apiKey, model };
}

interface ChatMessage {
  role: "system" | "user";
  content: string;
}

const REQUEST_TIMEOUT_MS = 60_000;
const REQUEST_ATTEMPTS = 2;
const SUMMARY_MAX_CHARACTERS = 60;

const SUMMARY_SYSTEM_PROMPT =
  "仅依据给定的标题与来源撰写一句不超过 60 字的中文摘要；" +
  "不得补充标题中未出现的事实、数字或结论；不确定时用中性表述（如“值得关注”）；" +
  '只输出 JSON 数组 [{"index":1,"summary":"..."}]，不要额外文字。';

const OVERVIEW_MAX_CHARACTERS = 240;

const OVERVIEW_SYSTEM_PROMPT =
  "仅依据给定的各组标题与来源，用 2-3 句完整的中文句子写一段今日全局概要，概括各组看点，总长约 120-220 字；" +
  "每句以句号、问号或叹号结束，不要写 Markdown 标题、列表或编号；" +
  "不得补充标题中未出现的事实、数字或结论；不确定时用中性表述（如“值得关注”）；" +
  "直接输出概要文本本身，不要任何前后缀或标题。";

async function requestChatCompletion(
  config: LlmConfig,
  messages: ChatMessage[],
  maxTokens: number,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.2,
        max_tokens: maxTokens,
        messages,
      }),
    });
    if (!response.ok) {
      console.warn(`LLM 请求失败：HTTP ${response.status}`);
      return null;
    }
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
    };
    const message = payload.choices?.[0]?.message;
    const content = message?.content?.trim();
    if (!content && message?.reasoning_content) {
      console.warn("LLM 返回空 content（仅 reasoning_content），max_tokens 可能被推理耗尽");
    }
    return content || null;
  } catch (error) {
    console.warn(`LLM 请求异常：${error instanceof Error ? error.message : String(error)}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface ParsedSummaryEntry {
  index: number;
  summary: string;
}

/** 解析 JSON 数组（容忍 markdown 代码块包裹）；条数不足预期或格式非法返回 null */
export function parseSummaryResponse(content: string, expectedCount: number): ParsedSummaryEntry[] | null {
  let text = content.trim();
  const fenceMatch = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) text = fenceMatch[1].trim();
  const arrayStart = text.indexOf("[");
  const arrayEnd = text.lastIndexOf("]");
  if (arrayStart === -1 || arrayEnd <= arrayStart) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(arrayStart, arrayEnd + 1));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;

  const uniqueByIndex = new Map<number, ParsedSummaryEntry>();
  for (const rawEntry of parsed) {
    if (!rawEntry || typeof rawEntry !== "object") continue;
    const record = rawEntry as Record<string, unknown>;
    const indexValue = typeof record.index === "number" ? record.index : Number(record.index);
    const summaryValue = typeof record.summary === "string" ? record.summary.replace(/\s+/g, " ").trim() : "";
    if (!Number.isInteger(indexValue) || indexValue < 1 || indexValue > expectedCount || !summaryValue) continue;
    uniqueByIndex.set(indexValue, {
      index: indexValue,
      summary: truncateChars(summaryValue, SUMMARY_MAX_CHARACTERS),
    });
  }
  if (uniqueByIndex.size < expectedCount) return null;
  return [...uniqueByIndex.values()].sort((first, second) => first.index - second.index);
}

export interface SummaryRequestEntry {
  title: string;
  sourceLabel: string;
}

/** 一次 LLM 调用为给定条目批量生成一句话摘要（返回与入参等长的数组；失败重试 1 次，仍失败返回 null） */
export async function generateItemSummaries(
  config: LlmConfig,
  entries: SummaryRequestEntry[],
): Promise<string[] | null> {
  if (entries.length === 0) return [];
  const userLines = entries
    .map((entry, index) => `${index + 1}. [来源：${entry.sourceLabel}] ${entry.title}`)
    .join("\n");
  // reasoning 模型（如 glm-5.3-flash）会先消耗一部分 max_tokens 输出 reasoning_content，需留余量
  const maxTokens = Math.min(6_000, Math.max(800, entries.length * 200));
  const messages: ChatMessage[] = [
    { role: "system", content: SUMMARY_SYSTEM_PROMPT },
    { role: "user", content: `请为以下 ${entries.length} 条内容分别撰写摘要：\n${userLines}` },
  ];

  for (let attempt = 1; attempt <= REQUEST_ATTEMPTS; attempt++) {
    const content = await requestChatCompletion(config, messages, maxTokens);
    if (!content) continue;
    const parsedEntries = parseSummaryResponse(content, entries.length);
    if (parsedEntries) {
      const summaries = new Array<string>(entries.length).fill("");
      for (const entry of parsedEntries) summaries[entry.index - 1] = entry.summary;
      return summaries;
    }
    console.warn(`AI 逐条摘要解析失败（第 ${attempt}/${REQUEST_ATTEMPTS} 次）：预期 ${entries.length} 条`);
  }
  return null;
}

export interface OverviewGroupInput {
  groupTitle: string;
  titles: string[];
}

/** 一次 LLM 调用生成约 120-220 字今日全局概要（完整句子，超长按句末标点裁剪）；失败返回 null */
export async function generateDailyOverview(
  config: LlmConfig,
  groups: OverviewGroupInput[],
): Promise<string | null> {
  const groupLines = groups
    .filter((group) => group.titles.length > 0)
    .map((group) => `${group.groupTitle}：\n${group.titles.map((title) => `- ${title}`).join("\n")}`)
    .join("\n");
  if (!groupLines) return null;

  const messages: ChatMessage[] = [
    { role: "system", content: OVERVIEW_SYSTEM_PROMPT },
    { role: "user", content: `今日各组要点标题：\n${groupLines}` },
  ];

  for (let attempt = 1; attempt <= REQUEST_ATTEMPTS; attempt++) {
    // reasoning 模型会先消耗 max_tokens 输出 reasoning_content，需为概要正文留足余量
    const content = await requestChatCompletion(config, messages, 4_000);
    if (!content) continue;
    const cleaned = content.replace(/^#+\s*/gm, "").replace(/\s+/g, " ").trim();
    if (Array.from(cleaned).length < 20) {
      console.warn(`AI 今日概要过短（第 ${attempt}/${REQUEST_ATTEMPTS} 次），重试`);
      continue;
    }
    // 按完整句子边界裁剪，绝不再从句子中间截断并追加省略号
    return clampOverviewAtSentenceBoundary(cleaned, OVERVIEW_MAX_CHARACTERS);
  }
  return null;
}
