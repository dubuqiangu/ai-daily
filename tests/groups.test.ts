import test from "node:test";
import assert from "node:assert/strict";
import {
  GROUPS,
  GROUP_CHIPS,
  GROUP_IDS,
  isGroupId,
  type GroupMeta,
} from "../src/lib/groups.ts";
import { SEARCH_GROUP_CHIPS } from "../src/lib/search.ts";

test("GROUPS：6 个分组齐全、id 顺序固定且各字段非空", () => {
  assert.equal(GROUPS.length, 6);
  assert.deepEqual(
    GROUPS.map((group) => group.id),
    ["github", "ai-news", "official", "papers", "newsletter", "cn"],
  );
  assert.deepEqual(GROUP_IDS, GROUPS.map((group) => group.id));
  for (const group of GROUPS as GroupMeta[]) {
    for (const field of ["label", "shortLabel", "description", "accent"] as const) {
      assert.ok(group[field].trim() !== "", `${group.id} 的 ${field} 不能为空`);
    }
    assert.equal(isGroupId(group.id), true);
  }
  assert.equal(isGroupId("all"), false);
  assert.equal(isGroupId("unknown-group"), false);
});

test("GROUP_CHIPS：首项为「全部」，其余按 GROUPS 顺序取 shortLabel；搜索页 chip 复用同一清单", () => {
  assert.deepEqual(GROUP_CHIPS, [
    { id: "all", label: "全部" },
    { id: "github", label: "GitHub" },
    { id: "ai-news", label: "新闻" },
    { id: "official", label: "官方" },
    { id: "papers", label: "论文" },
    { id: "newsletter", label: "Newsletter" },
    { id: "cn", label: "中文" },
  ]);
  assert.deepEqual(
    GROUP_CHIPS.slice(1),
    GROUPS.map((group) => ({ id: group.id, label: group.shortLabel })),
  );
  assert.equal(SEARCH_GROUP_CHIPS, GROUP_CHIPS);
});
