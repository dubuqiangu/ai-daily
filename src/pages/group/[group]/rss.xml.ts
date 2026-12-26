import type { APIRoute } from "astro";
import { GROUPS, feed, itemsInGroup, sourcesInGroup } from "@/lib/data";
import { buildGroupRssXml } from "@/lib/group-rss";
import { normalizeBasePath, normalizeOrigin } from "@/lib/seo";

/** 为每个分组预生成 /group/<id>/rss.xml（与 /group/<id>/ 页面并存） */
export function getStaticPaths() {
  return GROUPS.map((group) => ({ params: { group: group.id } }));
}

export const GET: APIRoute = ({ site, params }) => {
  const groupMeta = GROUPS.find((candidate) => candidate.id === params.group);
  if (!groupMeta) {
    return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const xml = buildGroupRssXml({
    items: itemsInGroup(groupMeta.id),
    sources: sourcesInGroup(groupMeta.id),
    group: groupMeta,
    generatedAt: feed.generatedAt,
    origin: normalizeOrigin(site),
    basePath: normalizeBasePath(import.meta.env.BASE_URL),
  });

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
    },
  });
};
