/** 标题分词与相似度（纯函数）。 */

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
 * 标题相似度：取三路 Jaccard 的最大值（数字冲突时直接 0）：
 *   1. 合并集：ascii ∪ cjk；
 *   2. ASCII 路径：双方 ascii 各 ≥ 3 且交集 ≥ 2；
 *   3. CJK 路径：双方 cjk 各 ≥ 3 且交集 ≥ 3。
 */
export function titleSimilarity(tokensA: TitleTokens, tokensB: TitleTokens): number {
  if (hasTitleNumberConflict(tokensA, tokensB)) return 0;
  const asciiA = new Set(tokensA.ascii);
  const asciiB = new Set(tokensB.ascii);
  const cjkA = new Set(tokensA.cjk);
  const cjkB = new Set(tokensB.cjk);
  const mergedA = new Set([...tokensA.ascii, ...tokensA.cjk]);
  const mergedB = new Set([...tokensB.ascii, ...tokensB.cjk]);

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
  return best;
}
