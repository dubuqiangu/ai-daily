/**
 * 聚焦分计算、相关报道构建与配额选取（纯函数）。
 *
 * 聚焦分 0–130 = 热度 0–60 + 共现 0–30 + 持续 0–20 + 首发 0–10 + 时效 0–10：
 * - 热度：(最高 heatScore ?? 0) × 0.6；
 * - 共现：min(30, max(0, sourceCount - 1) × 10)；
 * - 持续：period === "daily" ? 0 : min(20, max(0, scoredDays - 1) × 4)（只按有排名分的在榜天数，daysOn 不计分）；
 * - 首发：簇内含 official 与非 official 分组来源时 10；
 * - 时效：monthly 0；缺失 / 不可解析 / 晚于 anchorEnd 0；24h 内 10；之后每超 24h 减 3。
 * 配额：无每组保底；只收聚焦分 ≥ MIN_FOCUS_SCORE 的条目；
 *   Pass 2 每组 ≤3 且同 sourceId ≤2 → Pass 3a 放宽组上限 → Pass 3b 放宽 sourceId 上限。
 */
import type { GroupId } from "./types";
import { MIN_FOCUS_SCORE } from "./focus-types";
import type { FocusEntry, FocusPeriod, FocusReason, FocusRelated } from "./focus-types";
import {
  hasNonEmptyText,
  parsePublishedTimestamp,
  sourceOrgId,
  type FocusCluster,
  type FocusUnit,
} from "./focus-cluster";

export { MIN_FOCUS_SCORE };

const HOUR_MS = 60 * 60 * 1000;
const MAX_RELATED = 8;
const MAX_PER_GROUP = 3;
const MAX_PER_SOURCE = 2;

export function computeFreshnessScore(
  period: FocusPeriod,
  published: number | null,
  anchorEnd: number,
): number {
  if (period === "monthly") return 0;
  if (published === null || published > anchorEnd) return 0;
  const ageHours = (anchorEnd - published) / HOUR_MS;
  if (ageHours <= 24) return 10;
  return Math.max(0, 10 - 3 * Math.ceil((ageHours - 24) / 24));
}

export function compareRelatedUnits(unitA: FocusUnit, unitB: FocusUnit): number {
  const scoreA = unitA.maxHeatScore;
  const scoreB = unitB.maxHeatScore;
  if (scoreA !== scoreB) {
    if (scoreA === null) return 1;
    if (scoreB === null) return -1;
    return scoreB - scoreA;
  }
  const timeA = parsePublishedTimestamp(unitA.leader.publishedAt);
  const timeB = parsePublishedTimestamp(unitB.leader.publishedAt);
  if (timeA !== timeB) {
    if (timeA === null) return 1;
    if (timeB === null) return -1;
    return timeB - timeA;
  }
  if (unitA.leader.sourceId === unitB.leader.sourceId) return 0;
  return unitA.leader.sourceId < unitB.leader.sourceId ? -1 : 1;
}

interface RelatedCandidate {
  entry: FocusRelated;
  unit: FocusUnit | null;
}

function pickFallbackSourceId(cluster: FocusCluster, orgId: string): string {
  const sourceIds = [...(cluster.orgSources.get(orgId) ?? [])];
  const nonLeaderSourceIds = sourceIds.filter((sourceId) => sourceId !== cluster.leader.sourceId).sort();
  if (nonLeaderSourceIds.length > 0) return nonLeaderSourceIds[0];
  const sortedSourceIds = sourceIds.sort();
  return sortedSourceIds[0] ?? orgId;
}

/**
 * 相关报道按 org 聚合（每个非 leader 机构一条）：
 * - 该机构在簇内有其他 unit 的 leader 时，取 compareRelatedUnits 最优 unit，带标题 / 链接 / 分组；
 * - 否则仅同链接收录（matchedSources），以 title / url / group 为 null 占位；
 * - 排序：有标题链接的在前（compareRelatedUnits），仅同链接的在后（sourceId 升序）；
 * - 截断 MAX_RELATED，relatedTotal = sourceCount - 1 不截断。
 */
export function buildRelatedEntries(cluster: FocusCluster): FocusRelated[] {
  const leaderOrg = sourceOrgId(cluster.leader.sourceId, cluster.leader.group);
  const candidates: RelatedCandidate[] = [];
  for (const orgId of cluster.orgs) {
    if (orgId === leaderOrg) continue;
    let bestUnit: FocusUnit | null = null;
    for (const unit of cluster.units) {
      if (unit === cluster.leaderUnit) continue;
      if (sourceOrgId(unit.leader.sourceId, unit.leader.group) !== orgId) continue;
      if (!bestUnit || compareRelatedUnits(unit, bestUnit) < 0) bestUnit = unit;
    }
    if (bestUnit) {
      candidates.push({
        unit: bestUnit,
        entry: {
          sourceId: bestUnit.leader.sourceId,
          orgId,
          title: bestUnit.leader.title,
          url: bestUnit.leader.url,
          group: bestUnit.leader.group,
        },
      });
    } else {
      candidates.push({
        unit: null,
        entry: {
          sourceId: pickFallbackSourceId(cluster, orgId),
          orgId,
          title: null,
          url: null,
          group: null,
        },
      });
    }
  }
  candidates.sort((candidateA, candidateB) => {
    if (candidateA.unit && candidateB.unit) return compareRelatedUnits(candidateA.unit, candidateB.unit);
    if (candidateA.unit) return -1;
    if (candidateB.unit) return 1;
    if (candidateA.entry.sourceId === candidateB.entry.sourceId) {
      if (candidateA.entry.orgId === candidateB.entry.orgId) return 0;
      return candidateA.entry.orgId < candidateB.entry.orgId ? -1 : 1;
    }
    return candidateA.entry.sourceId < candidateB.entry.sourceId ? -1 : 1;
  });
  return candidates.slice(0, MAX_RELATED).map((candidate) => candidate.entry);
}

export function buildFocusEntry(
  cluster: FocusCluster,
  period: FocusPeriod,
  anchorEnd: number,
): FocusEntry {
  const leader = cluster.leader;
  const sourceCount = cluster.orgs.size;
  const daysOn = cluster.days.size;
  const scoredDays = cluster.scoredDays.size;
  const maxHeatScore = cluster.maxHeatScore;
  const leaderPublished = parsePublishedTimestamp(leader.publishedAt);

  const heatPart = (maxHeatScore ?? 0) * 0.6;
  const cooccurrencePart = Math.min(30, Math.max(0, sourceCount - 1) * 10);
  const persistenceDays = scoredDays;
  const persistencePart =
    period === "daily" ? 0 : Math.min(20, Math.max(0, persistenceDays - 1) * 4);
  const hasOfficialGroup = cluster.groups.has("official");
  const hasNonOfficialGroup = [...cluster.groups].some((group) => group !== "official");
  const officialFirstPart = hasOfficialGroup && hasNonOfficialGroup ? 10 : 0;
  const freshnessPart = computeFreshnessScore(period, leaderPublished, anchorEnd);
  const focusScore =
    Math.round(
      (heatPart + cooccurrencePart + persistencePart + officialFirstPart + freshnessPart) * 10,
    ) / 10;

  const reasons: FocusReason[] = [];
  if (sourceCount >= 2) reasons.push("multi-source");
  if (maxHeatScore !== null && maxHeatScore >= 100) reasons.push("top-of-source");
  if (period !== "daily" && scoredDays >= 2) reasons.push("persistent");
  if (officialFirstPart > 0) reasons.push("official-first");
  if (period !== "monthly" && leaderPublished !== null && freshnessPart === 10) {
    reasons.push("fresh");
  }

  return {
    id: leader.id,
    title: leader.title,
    url: leader.url,
    sourceId: leader.sourceId,
    group: leader.group,
    heat: typeof leader.heat === "number" && Number.isFinite(leader.heat) ? leader.heat : null,
    heatLabel: hasNonEmptyText(leader.heatLabel) ? (leader.heatLabel as string) : null,
    heatScore: maxHeatScore,
    summary: hasNonEmptyText(leader.summary) ? (leader.summary as string) : null,
    publishedAt: leader.publishedAt ?? null,
    focusScore,
    reasons,
    related: buildRelatedEntries(cluster),
    sourceCount,
    relatedTotal: Math.max(0, sourceCount - 1),
    daysOn,
    scoredDays,
    mergedCount: cluster.mergedCount,
  };
}

export function compareFocusEntries(a: FocusEntry, b: FocusEntry): number {
  if (a.focusScore !== b.focusScore) return b.focusScore - a.focusScore;
  const timeA = parsePublishedTimestamp(a.publishedAt);
  const timeB = parsePublishedTimestamp(b.publishedAt);
  if (timeA !== timeB) {
    if (timeA === null) return 1;
    if (timeB === null) return -1;
    return timeB - timeA;
  }
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/**
 * 配额选取：无每组保底，只收聚焦分 ≥ MIN_FOCUS_SCORE；
 * Pass 2 每组 ≤3 且同 sourceId ≤2 → Pass 3a 放宽组上限（仍守 sourceId ≤2）→ Pass 3b 放宽 sourceId 上限。
 * 达标不足时如实少于 boardSize。
 */
export function selectFocusEntries(candidates: FocusEntry[], boardSize: number): FocusEntry[] {
  const eligible = candidates.filter((entry) => entry.focusScore >= MIN_FOCUS_SCORE);
  const selected: FocusEntry[] = [];
  const selectedIds = new Set<string>();
  const groupCounts = new Map<GroupId, number>();
  const sourceCounts = new Map<string, number>();

  const selectEntry = (entry: FocusEntry): void => {
    selected.push(entry);
    selectedIds.add(entry.id);
    groupCounts.set(entry.group, (groupCounts.get(entry.group) ?? 0) + 1);
    sourceCounts.set(entry.sourceId, (sourceCounts.get(entry.sourceId) ?? 0) + 1);
  };

  // Pass 2：每组 ≤3、同 sourceId ≤2
  for (const entry of eligible) {
    if (selected.length >= boardSize) break;
    if (selectedIds.has(entry.id)) continue;
    if ((groupCounts.get(entry.group) ?? 0) >= MAX_PER_GROUP) continue;
    if ((sourceCounts.get(entry.sourceId) ?? 0) >= MAX_PER_SOURCE) continue;
    selectEntry(entry);
  }

  // Pass 3a：放宽组上限，仍守同 sourceId ≤2
  for (const entry of eligible) {
    if (selected.length >= boardSize) break;
    if (selectedIds.has(entry.id)) continue;
    if ((sourceCounts.get(entry.sourceId) ?? 0) >= MAX_PER_SOURCE) continue;
    selectEntry(entry);
  }

  // Pass 3a：放宽组上限，仍守同 sourceId ≤2
  for (const entry of eligible) {
    if (selected.length >= boardSize) break;
    if (selectedIds.has(entry.id)) continue;
    if ((sourceCounts.get(entry.sourceId) ?? 0) >= MAX_PER_SOURCE) continue;
    selectEntry(entry);
  }

  // Pass 3b：放宽 sourceId 上限
  for (const entry of eligible) {
    if (selected.length >= boardSize) break;
    if (selectedIds.has(entry.id)) continue;
    selectEntry(entry);
  }

  return selected.sort(compareFocusEntries);
}
