/**
 * 标题分词、出版方后缀剥离与相似度（纯函数）。
 * 聚类口径：
 *   - 极短标题（任一侧总 token 数 < MIN_TOKENS_FOR_CLUSTER）不参与聚类；
 *   - 相似度取 Jaccard（三路）与 containment 的最大值：短标题被长标题完整包含时
 *     由 containment（≥ CONTAINMENT_THRESHOLD，且较短侧与交集各 ≥ 4 token）抬高；
 *   - 数字 / 版本冲突优先返回 0；
 *   - 尾部出版方后缀（如「 - TechCrunch」）由 stripPublisherSuffix 在分词前剥离。
 */

/** 参与聚类的最小 token 数（ascii ∪ cjk）：任一侧少于该值直接判不相似，避免「OpenAI」这类极短标题误并 */
export const MIN_TOKENS_FOR_CLUSTER = 3;

/** containment 阈值：短标题被长标题完整包含时的相似度下限（在 titleSimilarity 内部判定，不随调用方 threshold 放宽） */
export const CONTAINMENT_THRESHOLD = 0.85;

/** containment 生效的最小规模：较短一侧 token 数下限 */
const MIN_TOKENS_FOR_CONTAINMENT = 4;

/** containment 生效的最小规模：交集 token 数下限 */
const MIN_INTERSECTION_FOR_CONTAINMENT = 4;

/** 剥离出版方后缀后，标题剩余正文的最短长度（去空白后）；不足则保留原标题 */
const MIN_REMAINDER_LENGTH = 2;

/**
 * 标题尾部出版方 / 来源后缀白名单（小写比较；保守白名单，不泛化剥离任意「 - xxx」）。
 * 覆盖常见科技 / 新闻出版方与中文科技媒体。
 */
const PUBLISHER_SUFFIX_WHITELIST: ReadonlySet<string> = new Set([
  "techcrunch",
  "the verge",
  "venturebeat",
  "ars technica",
  "wired",
  "engadget",
  "zdnet",
  "reuters",
  "bloomberg",
  "the information",
  "hacker news",
  "the new york times",
  "the wall street journal",
  "financial times",
  "cnbc",
  "the guardian",
  "bbc",
  "mit technology review",
  "ieee spectrum",
  "infoq",
  "36氪",
  "机器之心",
  "量子位",
  "新智元",
  "少数派",
  "虎嗅",
  "极客公园",
  "it之家",
]);

/** 标题与出版方后缀之间的分隔符：两侧需有空白（` - ` / ` | ` / ` – ` / ` — `） */
const PUBLISHER_SEPARATOR_PATTERN = /\s+[-–—|]\s+/g;

const TITLE_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "these",
  "those",
  "are",
  "was",
  "were",
  "has",
  "have",
  "had",
  "will",
  "can",
  "could",
  "should",
  "would",
  "not",
  "but",
  "into",
  "over",
  "after",
  "before",
  "than",
  "then",
  "also",
  "more",
  "most",
  "all",
  "about",
  "how",
  "why",
  "what",
  "when",
  "who",
  "its",
  "it",
  "new",
  "ai",
  "by",
  "at",
  "as",
  "of",
  "to",
  "in",
  "on",
  "or",
  "an",
  "a",
  "is",
  "it",
  "you",
  "your",
  "our",
  "we",
  "us",
  "one",
  "two",
  "now",
  "just",
  "get",
  "gets",
  "got",
  "out",
  "up",
  "top",
  "best",
  "first",
  "launches",
  "launch",
  "announces",
  "announced",
  "releases",
  "released",
  "introducing",
  "introduces",
  "update",
  "updates",
  "available",
  "using",
  "use",
  "2024",
  "2025",
  "2026",
]);

export interface TitleTokens {
  /** ASCII 字母数字词：长度 ≥ 3、去停用词、纯数字不算 */
  ascii: string[];
  /** 连续 CJK 段的字符 bigram（单字段丢弃） */
  cjk: string[];
  /** 数字 / 版本号 token（如 5.6、5、2026、4），去重 */
  numbers: string[];
}

/**
 * 标题分词：小写、去 URL、非字母数字/非 CJK 字符视为分隔（保留 `.` 识别版本号）。
 * 返回 { ascii, cjk, numbers }，三组各自去重且保持首次出现顺序。
 */
export function tokenizeTitle(title: string): TitleTokens {
  if (typeof title !== "string" || !title) return { ascii: [], cjk: [], numbers: [] };
  const normalized = title
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\bwww\.\S+/gi, " ")
    .toLowerCase()
    .replace(/[^a-z0-9.\p{Script=Han}]+/gu, " ");

  const asciiTokens = new Set<string>();
  for (const match of normalized.matchAll(/[a-z0-9]+/g)) {
    const word = match[0];
    if (/^\d+$/.test(word)) continue;
    if (word.length < 3 || TITLE_STOPWORDS.has(word)) continue;
    asciiTokens.add(word);
  }

  const cjkTokens = new Set<string>();
  for (const match of normalized.matchAll(/\p{Script=Han}+/gu)) {
    const run = match[0];
    if (run.length < 2) continue;
    for (let index = 0; index + 1 < run.length; index += 1) {
      cjkTokens.add(run.slice(index, index + 2));
    }
  }

  const numberTokens = new Set<string>();
  for (const match of normalized.matchAll(/\d+(?:\.\d+)*/g)) {
    numberTokens.add(match[0]);
  }

  return {
    ascii: [...asciiTokens],
    cjk: [...cjkTokens],
    numbers: [...numberTokens],
  };
}

/**
 * 剥离标题尾部的出版方 / 来源后缀（仅用于聚类分词，不改展示标题）。
 * 规则：
 *   - 只在最后一个 ` - ` / ` | ` / ` – ` / ` — ` 分隔符处切分（两侧需有空白）；
 *   - 尾部去空白后大小写不敏感地等于 PUBLISHER_SUFFIX_WHITELIST 中的出版方才剥离；
 *   - 剩余正文去空白后不足 MIN_REMAINDER_LENGTH 个字符时保留原标题；
 *   - 不匹配时原样返回 title。
 */
export function stripPublisherSuffix(title: string): string {
  if (typeof title !== "string" || title.trim() === "") return title;
  const trimmedTitle = title.trim();
  let lastSeparatorIndex = -1;
  let lastSeparatorLength = 0;
  for (const match of trimmedTitle.matchAll(PUBLISHER_SEPARATOR_PATTERN)) {
    lastSeparatorIndex = match.index ?? -1;
    lastSeparatorLength = match[0].length;
  }
  if (lastSeparatorIndex < 0) return title;
  const suffix = trimmedTitle.slice(lastSeparatorIndex + lastSeparatorLength).trim();
  if (!PUBLISHER_SUFFIX_WHITELIST.has(suffix.toLowerCase())) return title;
  const headline = trimmedTitle.slice(0, lastSeparatorIndex).trim();
  if (headline.length < MIN_REMAINDER_LENGTH) return title;
  return headline;
}

function countIntersection(tokensA: Set<string>, tokensB: Set<string>): number {
  const [smaller, larger] = tokensA.size <= tokensB.size ? [tokensA, tokensB] : [tokensB, tokensA];
  let intersection = 0;
  for (const token of smaller) {
    if (larger.has(token)) intersection += 1;
  }
  return intersection;
}

function jaccardOfSets(tokensA: Set<string>, tokensB: Set<string>): number {
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  const intersection = countIntersection(tokensA, tokensB);
  if (intersection === 0) return 0;
  return intersection / (tokensA.size + tokensB.size - intersection);
}

/** 版本 / 数字冲突守卫：双方 numbers 都非空且交集为空 → 不相似（一方无数字不拦截） */
export function hasTitleNumberConflict(tokensA: TitleTokens, tokensB: TitleTokens): boolean {
  if (tokensA.numbers.length === 0 || tokensB.numbers.length === 0) return false;
  return countIntersection(new Set(tokensA.numbers), new Set(tokensB.numbers)) === 0;
}

/**
 * containment（短标题被长标题完整包含的比例 = 交集 / 较短一侧大小）：
 * 仅在较短侧 ≥ 4 token、交集 ≥ 4 token 且比例 ≥ CONTAINMENT_THRESHOLD 时返回该比例，否则返回 0。
 * 阈值在此处内部生效，不会被调用方 threshold（如 0.6）放宽。
 */
function containmentSimilarity(mergedA: Set<string>, mergedB: Set<string>): number {
  const smallerSize = Math.min(mergedA.size, mergedB.size);
  if (smallerSize < MIN_TOKENS_FOR_CONTAINMENT) return 0;
  const intersection = countIntersection(mergedA, mergedB);
  if (intersection < MIN_INTERSECTION_FOR_CONTAINMENT) return 0;
  const containment = intersection / smallerSize;
  return containment >= CONTAINMENT_THRESHOLD ? containment : 0;
}

/**
 * 标题相似度（数字冲突优先返回 0；任一侧总 token 数 < MIN_TOKENS_FOR_CLUSTER 返回 0）：
 * 取三路 Jaccard 与 containment 的最大值：
 *   1. 合并集：ascii ∪ cjk；
 *   2. ASCII 路径：双方 ascii 各 ≥ 3 且交集 ≥ 2；
 *   3. CJK 路径：双方 cjk 各 ≥ 3 且交集 ≥ 3；
 *   4. containment：合并集上较短侧 ≥ 4 token、交集 ≥ 4 token 且比例 ≥ CONTAINMENT_THRESHOLD。
 */
export function titleSimilarity(tokensA: TitleTokens, tokensB: TitleTokens): number {
  if (hasTitleNumberConflict(tokensA, tokensB)) return 0;
  const asciiA = new Set(tokensA.ascii);
  const asciiB = new Set(tokensB.ascii);
  const cjkA = new Set(tokensA.cjk);
  const cjkB = new Set(tokensB.cjk);
  const mergedA = new Set([...tokensA.ascii, ...tokensA.cjk]);
  const mergedB = new Set([...tokensB.ascii, ...tokensB.cjk]);

  if (mergedA.size < MIN_TOKENS_FOR_CLUSTER || mergedB.size < MIN_TOKENS_FOR_CLUSTER) return 0;

  let best = jaccardOfSets(mergedA, mergedB);
  if (tokensA.ascii.length >= 3 && tokensB.ascii.length >= 3) {
    if (countIntersection(asciiA, asciiB) >= 2) {
      best = Math.max(best, jaccardOfSets(asciiA, asciiB));
    }
  }
  if (tokensA.cjk.length >= 3 && tokensB.cjk.length >= 3) {
    if (countIntersection(cjkA, cjkB) >= 3) {
      best = Math.max(best, jaccardOfSets(cjkA, cjkB));
    }
  }
  best = Math.max(best, containmentSimilarity(mergedA, mergedB));
  return best;
}
