import type { APIRoute } from "astro";
import { feed } from "@/lib/data";

/**
 * 构建期静态端点：供客户端「刷新」按钮检查站点是否有新版本。
 * 只暴露抓取时间与计数，不包含任何凭据或完整数据。
 */
export const GET: APIRoute = () => {
  const body = JSON.stringify({
    generatedAt: feed.generatedAt,
    itemCount: feed.items.length,
    sourceCount: feed.sources.length,
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
};
