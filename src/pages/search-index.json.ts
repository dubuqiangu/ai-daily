import type { APIRoute } from "astro";
import { feed } from "@/lib/data";
import { buildSearchIndex } from "@/lib/search";

/**
 * 构建期静态端点：全站搜索索引（精简字段，不含凭据）。
 * 搜索页挂载后按需拉取；不进入首屏 HTML，保证页面本身仍然很轻。
 */
export const GET: APIRoute = () => {
  const body = JSON.stringify(buildSearchIndex(feed));
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
    },
  });
};
